extends Control
# Read-only engineering viewer. No solver commands and no assessment.
const TEAL := Color("41ded1")
const TEXT := Color("e8f3ff")
const MUTED := Color("a2b7cc")
const GOLD := Color("ffd18b")
const SERIES := ["S01    Free movement", "S02    Plane contact", "S03    Two tools",
    "Pulse    Heart rate", "Pulse    Respiration", "Pulse    Systolic", "Pulse    Diastolic", "Pulse    Oxygen"]
const UNITS := ["m", "m", "m", "1/min", "1/min", "mmHg", "mmHg", "fraction"]
var samples: Array = []
var series_count := 8
var cursor := HSlider.new()
var select := OptionButton.new()
var status := "Open a diagnostic report.json or pass its path after --"
var folder := ""
var playing := false
var play := Button.new()
var dialog := FileDialog.new()
var elapsed := 0.0

func _ready():
    var open := Button.new()
    open.text = "Open report"
    open.position = Vector2(922, 40)
    open.size = Vector2(148, 44)
    add_child(open)
    dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
    dialog.access = FileDialog.ACCESS_FILESYSTEM
    dialog.filters = PackedStringArray(["*.json ; Diagnostic report"])
    add_child(dialog)
    dialog.file_selected.connect(load_report)
    open.pressed.connect(func(): dialog.popup_centered_ratio(0.7))
    for title in SERIES:
        select.add_item(title)
    select.position = Vector2(70, 202)
    select.size = Vector2(240, 40)
    select.item_selected.connect(change_series)
    add_child(select)
    cursor.position = Vector2(214, 539)
    cursor.size = Vector2(812, 36)
    cursor.value_changed.connect(func(_value): queue_redraw())
    add_child(cursor)
    play.position = Vector2(70, 524)
    play.size = Vector2(114, 42)
    play.pressed.connect(toggle)
    add_child(play)
    stop()
    var args := OS.get_cmdline_user_args()
    if args.size():
        load_report(args[0])
    if args.has("--check"):
        for index in series_count:
            select.select(index)
            change_series(index)
            if samples.is_empty():
                get_tree().quit(1)
                return
        print("Verified %d recorded series" % series_count)
        get_tree().quit()

func stop():
    playing = false
    play.text = "Play trace"

func toggle():
    if playing or samples.is_empty():
        stop()
        return
    if cursor.value == cursor.max_value:
        cursor.value = 0
    playing = true
    play.text = "Pause"

func _process(delta):
    if playing:
        elapsed += delta
        if elapsed >= 0.04:
            elapsed = 0
            cursor.value += 1
            if cursor.value >= cursor.max_value:
                stop()

func load_report(path: String):
    stop()
    samples.clear()
    folder = ""
    status = "Cannot display this report. Check file integrity and probe results."
    queue_redraw()
    if not FileAccess.file_exists(path):
        return
    var report = JSON.parse_string(FileAccess.get_file_as_string(path))
    if not report is Dictionary or not report.get("files") is Dictionary:
        return
    var solo: bool = report.get("mode") == "mechanics-only"
    var traces := ["sofa1/mechanics.json"]
    var engines := ["mechanics"]
    if not solo:
        traces.append("pulse1.csv")
        engines.append("physiology")
    for name in traces:
        var data_path := path.get_base_dir().path_join(name)
        if not FileAccess.file_exists(data_path) or FileAccess.get_sha256(data_path) != report.files.get(name):
            return
    for engine in engines:
        if report.get("probes", {}).get(engine, {}).get("status") != "PASS":
            return
    series_count = 3 if solo else 8
    for i in SERIES.size():
        select.set_item_disabled(i, i >= series_count)
    if select.selected >= series_count:
        select.select(0)
    folder = path.get_base_dir()
    status = "Recorded probes    /    " + str(report.get("host", report.get("platform", ""))).left(60) + "    /    " + str(report.get("utc", "")).left(19) + " UTC"
    change_series(select.selected)

func change_series(index: int):
    stop()
    samples.clear()
    queue_redraw()
    if folder.is_empty():
        return
    if index < 3:
        var traces = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("sofa1/mechanics.json")))
        for row in traces["S0" + str(index+1)]:
            samples.append([row.ns / 1000000000.0, row.xyz_m[0][0 if index == 2 else 1]])
    else:
        var file := FileAccess.open(folder.path_join("pulse1.csv"), FileAccess.READ)
        file.get_csv_line()
        while not file.eof_reached():
            var row := file.get_csv_line()
            if row.size() == 10 and row[9] == "OK":
                samples.append([row[2].to_float(), row[index+1].to_float()])
    cursor.max_value = max(0, samples.size()-1)
    cursor.value = 0

func label_at(x, y, message, size_px, tint):
    draw_string(ThemeDB.fallback_font, Vector2(x, y), message, HORIZONTAL_ALIGNMENT_LEFT, -1, size_px, tint)

func _draw():
    draw_rect(Rect2(0,0,size.x,size.y), Color("091625"))
    label_at(48, 46, "OMEGA    /    VIRTUAL OT", 15, TEAL)
    label_at(48, 92, "Diagnostic review", 34, TEXT)
    label_at(48, 131, status, 16, MUTED)
    draw_rect(Rect2(48,174,1024,421), Color("10263b"))
    label_at(48,641,"SYNTHETIC DATA     /     Independent engine traces     /     Playback at 25 samples per second", 16, TEAL)
    label_at(48,673,"Engineering review only. Windows qualification and scientific approval remain open.", 16, GOLD)
    if samples.is_empty():
        return
    var low: float = samples[0][1]
    var high := low
    for pair in samples:
        low = min(low, pair[1])
        high = max(high, pair[1])
    for tick in 5:
        var y := 277 + 52 * tick
        draw_line(Vector2(180,y), Vector2(1026,y), Color("2a445d"))
        label_at(70,y+6,"%.5f" % lerpf(high,low,tick/4.0),14,MUTED)
    var points := PackedVector2Array()
    for i in samples.size():
        points.append(Vector2(180 + 846.0*i/max(1,samples.size()-1), 481 - 208*(samples[i][1]-low)/max(1e-10,high-low)))
    draw_polyline(points, TEAL, 2.5, true)
    var current := int(cursor.value)
    var dot := points[current]
    draw_line(Vector2(dot.x,268), Vector2(dot.x,490), GOLD)
    draw_circle(dot, 6, GOLD)
    label_at(548,231,"%.3f s      /      %.6f %s" % [samples[current][0], samples[current][1], UNITS[select.selected]],22,TEXT)
