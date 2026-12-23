# Plays the deck in PowerPoint for motion_preview.js: exports videos and presses trigger buttons in a real slide show.
# Keep this file ASCII only: Windows PowerShell 5.1 reads files without a BOM as ANSI.
param([Parameter(Mandatory)][string]$JobFile)
$ErrorActionPreference = 'Stop'
$job = [IO.File]::ReadAllText($JobFile) | ConvertFrom-Json

Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.Text; using System.Drawing; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class ShowWindow {
  public delegate bool Visit(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct Box { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Visit v, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, Visit v, IntPtr l);
  [DllImport("user32.dll")] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Box r);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint f);
  public static List<long> Tops(uint pid) {
    var found = new List<long>();
    EnumWindows((h, l) => { uint owner; GetWindowThreadProcessId(h, out owner); if (owner == pid && IsWindowVisible(h)) found.Add(h.ToInt64()); return true; }, IntPtr.Zero);
    return found;
  }
  public static long Child(long parent, string name) {
    long found = 0;
    EnumChildWindows((IntPtr)parent, (h, l) => { var s = new StringBuilder(99); GetClassName(h, s, 99); if (s.ToString() != name) return true; found = h.ToInt64(); return false; }, IntPtr.Zero);
    return found;
  }
  // Behind the user's other windows, without taking the focus.
  public static void SendToBack(long h) { SetWindowPos((IntPtr)h, (IntPtr)1, 0, 0, 0, 0, 0x13); }
  public static void Key(long h, int key) {
    PostMessage((IntPtr)h, 0x100, (IntPtr)key, (IntPtr)1);
    System.Threading.Thread.Sleep(60);
    PostMessage((IntPtr)h, 0x101, (IntPtr)key, (IntPtr)0xC0000001L);
  }
  // Returns false when nothing was drawn, which is what Windows does while the screen is locked.
  public static bool Shot(long h, double aspect, string file) {
    Box r; GetClientRect((IntPtr)h, out r);
    using (var all = new Bitmap(r.R, r.B)) {
      using (var g = Graphics.FromImage(all)) { var dc = g.GetHdc(); PrintWindow((IntPtr)h, dc, 3); g.ReleaseHdc(dc); }
      int w = Math.Min(r.R, (int)(r.B * aspect)), t = Math.Min(r.B, (int)(r.R / aspect));
      using (var slide = all.Clone(new Rectangle((r.R - w) / 2, (r.B - t) / 2, w, t), all.PixelFormat)) {
        slide.Save(file);
        var first = slide.GetPixel(0, 0);
        for (int y = 0; y < t; y += 6) for (int x = 0; x < w; x += 6) if (slide.GetPixel(x, y) != first) return true;
        return false;
      }
    }
  }
}
'@

function Export-Video($pres, $out, $hold, $fps) {
  $pres.CreateVideo($out, $false, $hold, 720, $fps, 80)
  $watch = [Diagnostics.Stopwatch]::StartNew()
  while ($pres.CreateVideoStatus -in 1, 2) {
    if ($watch.Elapsed.TotalMinutes -gt 9) { throw 'PowerPoint video export timed out' }
    Start-Sleep -Milliseconds 300
  }
  if ($pres.CreateVideoStatus -ne 3) { throw "PowerPoint video export failed (status $($pres.CreateVideoStatus))" }
}

function Clear-Effects($sequence) { for ($e = $sequence.Count; $e -ge 1; $e--) { $sequence.Item($e).Delete() } }

# A solid magenta page marks where the next page starts in the video.
function Add-Mark($pres, $index, $layout) {
  $mark = $pres.Slides.AddSlide($index, $layout)
  for ($s = $mark.Shapes.Count; $s -ge 1; $s--) { $mark.Shapes.Item($s).Delete() }
  $mark.FollowMasterBackground = 0
  $mark.DisplayMasterShapes = 0
  $mark.Background.Fill.Solid()
  $mark.Background.Fill.ForeColor.RGB = 0xFF00FF
  $mark.SlideShowTransition.EntryEffect = 0
}

# Keep only the pages to check. "early" adds a copy of the page where a button is pressed before anything else is clicked.
function Convert-ToCheckReel($pres, $pages) {
  $layout = $pres.Slides.Item(1).CustomLayout
  for ($i = $pres.Slides.Count; $i -ge 1; $i--) {
    $page = $pages | Where-Object { $_.slide -eq $i }
    if (!$page) { $pres.Slides.Item($i).Delete(); continue }
    $slide = $pres.Slides.Item($i)
    $slide.SlideShowTransition.Hidden = 0
    for ($n = $page.early.Count - 1; $n -ge 0; $n--) {
      $early = $page.early[$n]
      $copy = $slide.Duplicate().Item(1)
      $copy.SlideShowTransition.EntryEffect = 0
      $main = $copy.TimeLine.MainSequence
      $to = 1
      while ($to -le $main.Count -and $main.Item($to).Timing.TriggerType -ne 1) { $to++ }
      $from = $main.Count - $early.tail + 1
      for ($e = 0; $e -lt $early.count; $e++) { if ($from -ne $to) { $main.Item($from + $e).MoveTo($to + $e) } }
      # An object that has not entered yet stays hidden in a real show, whatever else is played on it.
      for ($e = $early.unseen.Count - 1; $e -ge 0; $e--) { $main.Item($to + $early.unseen[$e]).Delete() }
      Add-Mark $pres ($i + 1) $layout
    }
    # The video leaves a page the moment its last effect ends; an off-page shape keeps the finished picture on screen.
    if ($slide.TimeLine.MainSequence.Count) {
      $rest = $slide.TimeLine.MainSequence.AddEffect($slide.Shapes.AddShape(1, -60, -60, 10, 10), 1, 0, 3)
      $rest.Timing.TriggerDelayTime = 0.8
    }
    if ($page.morph) {
      $before = $pres.Slides.Item($i - 1).Duplicate().Item(1)
      Clear-Effects $before.TimeLine.MainSequence
      for ($q = $before.TimeLine.InteractiveSequences.Count; $q -ge 1; $q--) { Clear-Effects $before.TimeLine.InteractiveSequences.Item($q) }
      $before.SlideShowTransition.EntryEffect = 0
      $before.SlideShowTransition.Hidden = 0
    } else { $slide.SlideShowTransition.EntryEffect = 0 }
    Add-Mark $pres $i $layout
  }
}

# Milliseconds each click takes; index 0 is what plays by itself when the page opens.
function Get-ClickLengths($sequence) {
  $lengths = New-Object System.Collections.ArrayList; [void]$lengths.Add(0)
  $offset = 0
  for ($e = 1; $e -le $sequence.Count; $e++) {
    $timing = $sequence.Item($e).Timing
    if ($timing.TriggerType -eq 1) { [void]$lengths.Add(0); $offset = 0 }
    elseif ($timing.TriggerType -eq 3) { $offset = $lengths[$lengths.Count - 1] }
    $length = $offset + 1000 * ($timing.TriggerDelayTime + [Math]::Min([Math]::Max($timing.Duration, 0), 15))
    $lengths[$lengths.Count - 1] = [Math]::Max($lengths[$lengths.Count - 1], $length)
  }
  return , $lengths
}

function Get-ClickOf($sequence, $name) {
  $click = 0
  for ($e = 1; $e -le $sequence.Count; $e++) {
    if ($sequence.Item($e).Timing.TriggerType -eq 1) { $click++ }
    if ($sequence.Item($e).Shape.Name -ceq $name) { return $click }
  }
  return 0
}

function Get-Covers($slide, $button) {
  $x = $button.Left + $button.Width / 2; $y = $button.Top + $button.Height / 2
  foreach ($shape in $slide.Shapes) {
    if ($shape.ZOrderPosition -gt $button.ZOrderPosition -and $shape.Visible -and
      $shape.Left -lt $x -and $shape.Left + $shape.Width -gt $x -and $shape.Top -lt $y -and $shape.Top + $shape.Height -gt $y) { $shape.Name }
  }
}

function Test-Buttons($pres, $buttons, $dir) {
  $results = @()
  # One copy of the page per button, with every other tab stop removed, so Tab always lands on the button under test.
  $copies = foreach ($button in $buttons) {
    $source = $pres.Slides.Item([int]$button.slide)
    $report.covers += @{ slide = $button.slide; trigger = $button.trigger; names = @(Get-Covers $source $source.Shapes.Item($button.trigger)) }
    $copy = $source.Duplicate().Item(1)
    $copy.MoveTo($pres.Slides.Count)
    $copy.SlideShowTransition.EntryEffect = 0
    $copy.SlideShowTransition.AdvanceOnTime = 0
    for ($q = $copy.TimeLine.InteractiveSequences.Count; $q -ge 1; $q--) {
      $sequence = $copy.TimeLine.InteractiveSequences.Item($q)
      if ($sequence.Item(1).Timing.TriggerShape.Name -cne $button.trigger) { Clear-Effects $sequence }
    }
    # What the other buttons bring in would otherwise be on the page from the start.
    foreach ($name in $button.hide) { $copy.Shapes.Item($name).Visible = 0 }
    for ($l = $copy.Hyperlinks.Count; $l -ge 1; $l--) { $copy.Hyperlinks.Item($l).Delete() }
    for ($s = $copy.Shapes.Count; $s -ge 1; $s--) {
      $shape = $copy.Shapes.Item($s)
      if ($shape.Type -eq 16) { $shape.Delete() } else { try { $shape.ActionSettings.Item(1).Action = 0 } catch {} }
    }
    @{ button = $button; id = $copy.SlideID }
  }
  $pres.Windows.Item(1).WindowState = 2
  $processId = [uint32](Get-Process POWERPNT | Select-Object -First 1).Id
  $before = [ShowWindow]::Tops($processId)
  $settings = $pres.SlideShowSettings
  $settings.ShowType = 2; $settings.ShowScrollbar = 0; $settings.RangeType = 1; $settings.AdvanceMode = 1
  $view = $settings.Run().View
  try {
    Start-Sleep -Milliseconds 700
    $top = [ShowWindow]::Tops($processId) | Where-Object { $before -notcontains $_ } | Select-Object -First 1
    if (!$top) { throw 'slide show window not found' }
    [ShowWindow]::SendToBack($top)
    $window = [ShowWindow]::Child($top, 'mdiClass')
    if (!$window) { $window = $top }
    $aspect = $pres.PageSetup.SlideWidth / $pres.PageSetup.SlideHeight
    $n = 0
    foreach ($copy in $copies) {
      $slide = $pres.Slides.FindBySlideID($copy.id)
      $main = $slide.TimeLine.MainSequence
      $lengths = Get-ClickLengths $main
      $pressed = Get-ClickLengths $slide.TimeLine.InteractiveSequences.Item(1)
      $play = [Math]::Max(300, [double]($pressed | Measure-Object -Maximum).Maximum)
      $last = $lengths.Count - 1
      $states = @($last)
      if ($copy.button.revealed) { $states = @((Get-ClickOf $main $copy.button.trigger), $last | Select-Object -Unique) }
      foreach ($click in $states) {
        $view.GotoSlide($slide.SlideIndex, -1)
        if ($click -gt 0) { $view.GotoClick($click) }
        Start-Sleep -Milliseconds ([int]($lengths[$click] + 500))
        $n++
        $shots = @(@{ ms = -1; file = "button_${n}_0.png" })
        if (![ShowWindow]::Shot($window, $aspect, (Join-Path $dir $shots[0].file))) { throw 'blank slide show window' }
        $step = $view.GetClickIndex()
        [ShowWindow]::Key($window, 9); Start-Sleep -Milliseconds 250
        [ShowWindow]::Key($window, 13)
        $watch = [Diagnostics.Stopwatch]::StartNew()
        $i = 0
        foreach ($at in 0.15, 0.4, 0.65, 0.9, 1) {
          $i++
          $due = $play * $at + $(if ($at -eq 1) { 500 } else { 0 })
          if ($due -gt $watch.ElapsedMilliseconds) { Start-Sleep -Milliseconds ([int]($due - $watch.ElapsedMilliseconds)) }
          $shot = @{ ms = [int]$watch.ElapsedMilliseconds; file = "button_${n}_$i.png" }
          [void][ShowWindow]::Shot($window, $aspect, (Join-Path $dir $shot.file))
          $shots += $shot
        }
        $results += @{ slide = $copy.button.slide; trigger = $copy.button.trigger; click = $click; clicks = $lengths.Count - 1
          advanced = ($view.GetClickIndex() -ne $step -or $view.Slide.SlideID -ne $copy.id); shots = $shots }
      }
    }
  } finally { try { $view.Exit() } catch {} }
  return , $results
}

$app = New-Object -ComObject PowerPoint.Application
$pres = $null
$report = @{ buttons = @(); covers = @() }
try {
  $pres = $app.Presentations.Open($job.deck, -1, 0, 0)
  Export-Video $pres $job.video 5 30
  $pres.Close(); $pres = $null
  $pres = $app.Presentations.Open($job.reelDeck, 0, 0, 0)
  Convert-ToCheckReel $pres $job.pages
  Export-Video $pres $job.reel 2 15
  $pres.Saved = -1; $pres.Close(); $pres = $null
  if ($job.buttons.Count) {
    $pres = $app.Presentations.Open($job.buttonDeck, 0, 0, -1)
    try { $report.buttons = Test-Buttons $pres $job.buttons $job.dir } catch { $report.buttonError = "$_" }
  }
} finally {
  if ($pres) { $pres.Saved = -1; $pres.Close() }
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
}
[IO.File]::WriteAllText($job.report, (ConvertTo-Json $report -Depth 6))
