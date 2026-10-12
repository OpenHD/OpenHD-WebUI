using Microsoft.AspNetCore.Mvc;
using System.Text.Json.Nodes;
using OpenHdWebUi.Server.Services.Settings;

namespace OpenHdWebUi.Server.Controllers;

[ApiController]
[Route("api/device-settings/{system:int}/{component:int}")]
public sealed class DeviceSettingsController : ControllerBase
{
    private static readonly SemaphoreSlim SessionLock = new(1, 1);
    [HttpGet]
    public Task<IActionResult> Get(int system, int component) => Execute(system, component,
        async (client, token) => Ok(await client.ReadAsync(token)));

    [HttpPut("{id}")]
    public Task<IActionResult> Put(int system, int component, string id, [FromBody] JsonObject request) => Execute(system, component,
        async (client, token) => request["value"] is { } value && await client.WriteAsync(id, value, token)
            ? Ok(new { accepted = true }) : BadRequest(new { accepted = false, message = "OpenHD rejected the setting" }));

    private async Task<IActionResult> Execute(int system, int component, Func<MavlinkSettingsClient, CancellationToken, Task<IActionResult>> operation)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(HttpContext.RequestAborted);
        timeout.CancelAfter(TimeSpan.FromSeconds(20));
        try
        {
            if (system is < 0 or > 255 || component is < 0 or > 255) return BadRequest();
            await SessionLock.WaitAsync(timeout.Token);
            try {
                await using var client = new MavlinkSettingsClient((byte)system, (byte)component);
                await client.ConnectAsync(timeout.Token); return await operation(client, timeout.Token);
            } finally { SessionLock.Release(); }
        }
        catch (ArgumentException e) { return BadRequest(new { message = e.Message }); }
        catch (Exception e) when (e is IOException or System.Net.Sockets.SocketException or OperationCanceledException)
        { return StatusCode(503, new { message = "Device settings unavailable; refresh after reconnecting" }); }
    }
}
