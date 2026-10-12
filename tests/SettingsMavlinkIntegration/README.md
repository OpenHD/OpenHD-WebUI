# MAVLink settings integration

Build OpenHD's `test_settings_server` target and run it on localhost. It serves a
real parameter service on port 15760 for 20 seconds. While it is running, execute:

```sh
dotnet run --project tests/SettingsMavlinkIntegration
```

The test reads the metadata and integer/string parameter inventory, accepts a
valid write, and verifies range and read-only rejections. It also works with the
older `test_settings_registry_tcp` fixture. The TCP server fixture exits normally
so its endpoint/provider shutdown is exercised.
