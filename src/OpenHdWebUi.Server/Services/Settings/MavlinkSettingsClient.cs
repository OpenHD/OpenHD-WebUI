// SPDX-License-Identifier: GPL-3.0-only
using System.Buffers.Binary;
using System.Net.Sockets;
using System.Text;
using System.Text.Json.Nodes;
using SetWire = OpenHdWebUi.Server.Services.Settings.MavlinkWire.PARAM_EXT_SET;
using ValueWire = OpenHdWebUi.Server.Services.Settings.MavlinkWire.PARAM_EXT_VALUE;
using AckWire = OpenHdWebUi.Server.Services.Settings.MavlinkWire.PARAM_EXT_ACK;

namespace OpenHdWebUi.Server.Services.Settings;

// Each operation owns a MAVLink TCP connection; no competing UDP listener or
// persistent-file writes. The OpenHD parameter provider validates every write.
public sealed class MavlinkSettingsClient : IAsyncDisposable
{
    private readonly TcpClient _tcp = new();
    private NetworkStream _stream = null!;
    private byte _sequence;
    private readonly byte _system, _component;
    private const byte SelfSystem = 255, SelfComponent = 189;
    private const int MaxFile = 1024 * 1024;
    private static readonly Dictionary<int, byte> CrcExtras = MavlinkWire.CrcExtras;

    public MavlinkSettingsClient(byte system, byte component)
    {
        if ((system != 100 && system != 101) || (component != 100 && component != 101 && component != 191))
            throw new ArgumentException("Unsupported OpenHD settings target");
        _system = system; _component = component;
    }

    public async Task ConnectAsync(CancellationToken cancellation)
    {
        // Deployment configuration only; never accept a network host from an HTTP request.
        var host = Environment.GetEnvironmentVariable("OPENHD_MAVLINK_HOST") ?? "127.0.0.1";
        var port = int.TryParse(Environment.GetEnvironmentVariable("OPENHD_MAVLINK_PORT"), out var p) ? p : 5760;
        await _tcp.ConnectAsync(host, port, cancellation);
        _stream = _tcp.GetStream();
    }

    private static ushort Accumulate(ushort crc, byte value)
    {
        var tmp = (byte)(value ^ (crc & 0xff)); tmp ^= (byte)(tmp << 4);
        return (ushort)((crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4));
    }

    private async Task SendAsync(int id, byte[] payload, CancellationToken cancellation)
    {
        var frame = new byte[12 + payload.Length];
        frame[0] = 0xfd; frame[1] = (byte)payload.Length;
        frame[4] = _sequence++; frame[5] = SelfSystem; frame[6] = SelfComponent;
        frame[7] = (byte)id; frame[8] = (byte)(id >> 8); frame[9] = (byte)(id >> 16);
        payload.CopyTo(frame, 10);
        ushort crc = 0xffff;
        for (var i = 1; i < frame.Length - 2; i++) crc = Accumulate(crc, frame[i]);
        crc = Accumulate(crc, CrcExtras[id]);
        BinaryPrimitives.WriteUInt16LittleEndian(frame.AsSpan(frame.Length - 2), crc);
        await _stream.WriteAsync(frame, cancellation);
    }

    private async Task ReadExactlyAsync(byte[] bytes, CancellationToken cancellation)
    {
        var offset = 0;
        while (offset < bytes.Length)
        {
            var n = await _stream.ReadAsync(bytes.AsMemory(offset), cancellation);
            if (n == 0) throw new IOException("MAVLink connection closed");
            offset += n;
        }
    }

    private async Task<(int Id, byte[] Payload)> ReceiveAsync(CancellationToken cancellation)
    {
        var magic = new byte[1];
        while (true)
        {
            await ReadExactlyAsync(magic, cancellation);
            if (magic[0] != 0xfd && magic[0] != 0xfe) continue;
            var v2 = magic[0] == 0xfd;
            var header = new byte[v2 ? 9 : 5]; await ReadExactlyAsync(header, cancellation);
            var bytes = new byte[header[0] + 2]; await ReadExactlyAsync(bytes, cancellation);
            if (v2 && (header[1] & 1) != 0) await ReadExactlyAsync(new byte[13], cancellation);
            var sys = header[v2 ? 4 : 2]; var comp = header[v2 ? 5 : 3];
            var id = v2 ? header[6] | (header[7] << 8) | (header[8] << 16) : header[4];
            if (sys != _system || comp != _component || !CrcExtras.TryGetValue(id, out var extra)) continue;
            ushort crc = 0xffff;
            foreach (var b in header) crc = Accumulate(crc, b);
            for (var i = 0; i < bytes.Length - 2; i++) crc = Accumulate(crc, bytes[i]);
            if (Accumulate(crc, extra) != BinaryPrimitives.ReadUInt16LittleEndian(bytes.AsSpan(bytes.Length - 2))) continue;
            // MAVLink 2 may truncate trailing zero fields.
            var payload = new byte[254]; Array.Copy(bytes, payload, bytes.Length - 2);
            return (id, payload);
        }
    }

    private async Task<byte[]> FtpAsync(ushort sequence, byte operation, byte session, uint offset, byte size,
        string? path, CancellationToken cancellation)
    {
        var payload = new byte[254]; payload[1] = _system; payload[2] = _component;
        BinaryPrimitives.WriteUInt16LittleEndian(payload.AsSpan(3), sequence);
        payload[5] = session; payload[6] = operation; payload[7] = size;
        BinaryPrimitives.WriteUInt32LittleEndian(payload.AsSpan(11), offset);
        if (path != null) { var bytes = Encoding.UTF8.GetBytes(path); bytes.CopyTo(payload, 15); payload[7] = (byte)(bytes.Length + 1); }
        await SendAsync(110, payload, cancellation);
        while (true)
        {
            var frame = await ReceiveAsync(cancellation);
            var r = frame.Payload;
            if (frame.Id != 110 || r[1] != SelfSystem || r[2] != SelfComponent ||
                BinaryPrimitives.ReadUInt16LittleEndian(r.AsSpan(3)) != (ushort)(sequence + 1) || r[8] != operation) continue;
            if (r[6] != 128 || r[7] > 239) throw new IOException("MAVLink metadata request rejected");
            return r;
        }
    }

    public async Task<JsonObject> ReadAsync(CancellationToken cancellation)
    {
        ushort sequence = 0;
        var open = await FtpAsync(sequence, 4, 0, 0, 0, "/openhd/settings.json", cancellation);
        var size = BinaryPrimitives.ReadUInt32LittleEndian(open.AsSpan(15)); var session = open[5];
        if (open[7] != 4 || size > MaxFile) throw new IOException("Invalid metadata size");
        using var content = new MemoryStream();
        while (content.Length < size)
        {
            sequence += 2;
            var read = await FtpAsync(sequence, 5, session, (uint)content.Length,
                (byte)Math.Min(239, size - content.Length), null, cancellation);
            if (read[5] != session || read[7] == 0 || content.Length + read[7] > size ||
                BinaryPrimitives.ReadUInt32LittleEndian(read.AsSpan(11)) != content.Length) throw new IOException("Invalid metadata block");
            content.Write(read, 15, read[7]);
        }
        var registry = JsonNode.Parse(content.ToArray())?.AsObject() ?? throw new IOException("Invalid metadata JSON");
        if (registry["version"]?.GetValue<int>() != 1 || registry["systemId"]?.GetValue<int>() != _system ||
            registry["componentId"]?.GetValue<int>() != _component || registry["settings"] is not JsonArray entries)
            throw new IOException("Incompatible settings metadata");
        var request = new byte[] { _system, _component }; await SendAsync(321, request, cancellation);
        var values = new Dictionary<string, JsonNode>();
        var indices = new HashSet<int>(); int count = -1;
        while (count < 0 || indices.Count < count)
        {
            var frame = await ReceiveAsync(cancellation); if (frame.Id != ValueWire.Id) continue;
            var b = frame.Payload;
            var advertised = BinaryPrimitives.ReadUInt16LittleEndian(b.AsSpan(ValueWire.param_count));
            var index = BinaryPrimitives.ReadUInt16LittleEndian(b.AsSpan(ValueWire.param_index));
            if (advertised > 4096 || index >= advertised || (count >= 0 && count != advertised)) throw new IOException("Parameter set changed; refresh");
            count = advertised; indices.Add(index);
            var id = Encoding.ASCII.GetString(b, ValueWire.param_id, 16).TrimEnd('\0');
            if (b[ValueWire.param_type] == 6) values[id] = JsonValue.Create(BinaryPrimitives.ReadInt32LittleEndian(b.AsSpan(ValueWire.param_value)))!;
            else if (b[ValueWire.param_type] == 11) values[id] = JsonValue.Create(Encoding.UTF8.GetString(b, ValueWire.param_value, 128).TrimEnd('\0'))!;
        }
        // Intersection with actual parameter enumeration, never catalog-only controls.
        var visible = new JsonArray();
        foreach (var node in entries)
        {
            if (node is not JsonObject e || e["id"] is not JsonValue idNode) continue;
            if (!values.TryGetValue(idNode.GetValue<string>(), out var value)) continue;
            var entry = JsonNode.Parse(e.ToJsonString())!.AsObject(); entry["value"] = value;
            visible.Add(entry);
        }
        registry["settings"] = visible; return registry;
    }

    public async Task<bool> WriteAsync(string id, JsonNode value, CancellationToken cancellation)
    {
        if (id.Length is < 1 or > 16 || id.Any(c => !(char.IsAsciiLetterOrDigit(c) || c == '_' || c == '.' || c == '-')))
            throw new ArgumentException("Invalid parameter ID");
        var payload = new byte[SetWire.Length]; payload[SetWire.target_system] = _system; payload[SetWire.target_component] = _component;
        Encoding.ASCII.GetBytes(id).CopyTo(payload, SetWire.param_id);
        if (value is JsonValue j && j.TryGetValue<int>(out var number))
        { BinaryPrimitives.WriteInt32LittleEndian(payload.AsSpan(SetWire.param_value), number); payload[SetWire.param_type] = 6; }
        else if (value is JsonValue s && s.TryGetValue<string>(out var text) && Encoding.UTF8.GetByteCount(text) <= 128 && !text.Contains('\0'))
        { Encoding.UTF8.GetBytes(text).CopyTo(payload, SetWire.param_value); payload[SetWire.param_type] = 11; }
        else throw new ArgumentException("Expected int32 or string of at most 128 bytes");
        await SendAsync(SetWire.Id, payload, cancellation);
        while (true)
        {
            var frame = await ReceiveAsync(cancellation); if (frame.Id != AckWire.Id) continue;
            var b = frame.Payload;
            if (Encoding.ASCII.GetString(b, AckWire.param_id, 16).TrimEnd('\0') != id) continue;
            if (b[AckWire.param_result] == 3) continue; // PARAM_ACK_IN_PROGRESS
            return b[AckWire.param_result] == 0;
        }
    }

    public ValueTask DisposeAsync() { _tcp.Dispose(); return ValueTask.CompletedTask; }
}
