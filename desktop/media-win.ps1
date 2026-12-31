[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
function Out-Line($s) { [Console]::Out.WriteLine($s); [Console]::Out.Flush() }

$mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$propType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$mgr = Await ($mgrType::RequestAsync()) $mgrType

function Pick {
  $s = $mgr.GetSessions() | Where-Object { $_.SourceAppUserModelId -like '*Spotify*' } | Select-Object -First 1
  if (-not $s) { $s = $mgr.GetCurrentSession() }
  $s
}

while (($line = [Console]::In.ReadLine()) -ne $null) {
  try {
    $s = Pick
    if (-not $s) { Out-Line '{"none":true}'; continue }
    if ($line -match '^seek (\d+(\.\d+)?)$') {
      $ticks = [long]([double]::Parse($Matches[1], [Globalization.CultureInfo]::InvariantCulture) * 10000000)
      $r = Await ($s.TryChangePlaybackPositionAsync($ticks)) ([bool]); Out-Line $(if ($r) { 'ok' } else { 'fail' }); continue
    }
    switch ($line.Trim()) {
      'state' {
        $p = Await ($s.TryGetMediaPropertiesAsync()) $propType
        $tl = $s.GetTimelineProperties()
        $playing = $s.GetPlaybackInfo().PlaybackStatus -eq 'Playing'
        $pos = $tl.Position.TotalSeconds - $tl.StartTime.TotalSeconds
        $dur = $tl.EndTime.TotalSeconds - $tl.StartTime.TotalSeconds
        if ($playing) { $pos += ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds }
        if ($dur -gt 0 -and $pos -gt $dur) { $pos = $dur }
        if ($pos -lt 0) { $pos = 0 }
        $o = [ordered]@{ title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle; dur = [math]::Round($dur, 2); pos = [math]::Round($pos, 2); playing = $playing }
        Out-Line ($o | ConvertTo-Json -Compress)
      }
      'next' { $r = Await ($s.TrySkipNextAsync()) ([bool]); Out-Line $(if ($r) { 'ok' } else { 'fail' }) }
      'prev' { $r = Await ($s.TrySkipPreviousAsync()) ([bool]); Out-Line $(if ($r) { 'ok' } else { 'fail' }) }
      'toggle' { $r = Await ($s.TryTogglePlayPauseAsync()) ([bool]); Out-Line $(if ($r) { 'ok' } else { 'fail' }) }
      default { Out-Line 'fail' }
    }
  } catch { Out-Line '{"none":true}' }
}
