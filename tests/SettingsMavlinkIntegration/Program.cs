using OpenHdWebUi.Server.Services.Settings;
using System.Text.Json.Nodes;
using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
Environment.SetEnvironmentVariable("OPENHD_MAVLINK_PORT", "15760");
await using (var client = new MavlinkSettingsClient(101, 100)) {
    await client.ConnectAsync(timeout.Token);
    var registry = await client.ReadAsync(timeout.Token);
    if (registry["settings"]!.AsArray().Count != 3) throw new Exception("Wrong parameter inventory");
    var text = registry["settings"]!.AsArray().Single(e => e!["id"]!.GetValue<string>() == "TEXT_TEST");
    if (text!["value"]!.GetValue<string>() != "initial") throw new Exception("String value mismatch");
}
foreach (var (id, value, accepted) in new[] { ("NEW_TEST", 1, true), ("NEW_TEST", 3, false), ("READ_ONLY", 7, false) }) {
    await using var client = new MavlinkSettingsClient(101, 100);
    await client.ConnectAsync(timeout.Token);
    if (await client.WriteAsync(id, JsonValue.Create(value)!, timeout.Token) != accepted) throw new Exception("Incorrect write result");
}
Console.WriteLine("WEBUI CLIENT / OPENHD MAVLINK INTEGRATION PASSED");
