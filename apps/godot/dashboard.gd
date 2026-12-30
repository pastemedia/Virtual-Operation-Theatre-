extends Control

const SCENES := {"Depth practice":"scope", "Live transfer":"live", "Live 3D FEM":"fem"}
var box := VBoxContainer.new()
var notes := Label.new()
var list := ItemList.new()

func label_for(value:String, size_px:int):
    var line := Label.new()
    line.text = value
    line.add_theme_font_size_override("font_size", size_px)
    box.add_child(line)
    return line

func action(row, title, callback):
    var button := Button.new()
    button.text = title
    button.custom_minimum_size = Vector2(210,48)
    button.pressed.connect(callback)
    row.add_child(button)

func _ready():
    RenderingServer.set_default_clear_color(Color("081825"))
    box.position = Vector2(56,40)
    box.size = Vector2(1008,610)
    box.add_theme_constant_override("separation",16)
    add_child(box)
    label_for("OMEGA    /    VIRTUAL OT      6.3",16).modulate = Color("64eed8")
    label_for("Simulation library",36)
    label_for("Multi-Specialty Operating Theatre & engineering labs   /   Depth runs locally. Live modes record SOFA and Pulse.",17)
    var row := HBoxContainer.new()
    box.add_child(row)
    action(row,"Operating Theatre · 6.3",open_theatre)
    for key in SCENES:
        action(row,key,launch.bind(SCENES[key]+".tscn"))
    action(row,"Skills · Browser",open_anatomy)
    label_for("Recent live sessions",24)
    list.size_flags_vertical = Control.SIZE_EXPAND_FILL
    box.add_child(list)
    var controls := HBoxContainer.new()
    box.add_child(controls)
    action(controls,"Refresh",refresh.bind(false))
    action(controls,"Export all CSV",refresh.bind(true))
    box.add_child(notes)
    var ok = refresh(false)
    if "--dashboard-check" in OS.get_cmdline_user_args():
        for scene in SCENES.values():
            ok = ok and load("res://"+scene+".tscn") != null
        print("DASHBOARD ", "PASS" if ok else "FAIL", " rows ",list.item_count)
        get_tree().quit(0 if ok else 1)

func open_theatre():
    var root := ProjectSettings.globalize_path("res://../../").simplify_path()
    var python := OS.get_environment("OMEGA_PYTHON")
    if OS.get_name() == "Windows" and FileAccess.file_exists(root.path_join("workers/mechanics/python/python.exe")):
        python = root.path_join("workers/mechanics/python/python.exe")
    elif python.is_empty():
        python = "python" if OS.get_name() == "Windows" else "python3"
    var server := root.path_join("build/scripts/theatre_server.py")
    if FileAccess.file_exists(server):
        var pid := OS.create_process(python, ["-B", server, "--port", "8760"])
        if pid > 0:
            OS.shell_open("http://127.0.0.1:8760/")
            notes.text = "Started Omega Virtual OT 6.0 Operating Theatre at http://127.0.0.1:8760/ (SQLite case log active)."
            return
    for candidate in ["out/theatre/omega-theatre.html", "evidence/omega-theatre.html"]:
        var path := root.path_join(candidate)
        if FileAccess.file_exists(path):
            OS.shell_open(path)
            notes.text = "Opened standalone Omega Virtual OT 6.0 Operating Theatre."
            return
    notes.text = "Run Theatre.cmd or python build/scripts/theatre_server.py to start the Operating Theatre."

func open_anatomy():
    var root := ProjectSettings.globalize_path("res://../../").simplify_path()
    for candidate in ["evidence/dashboard.html","out/results55/dashboard.html","out/results54/dashboard.html"]:
        var path := root.path_join(candidate)
        if FileAccess.file_exists(path):
            if OS.shell_open(path) == OK:
                notes.text = "Open a course in your browser. Skills reports stay in that browser."
            else:
                notes.text = "Open dashboard.html in a WebGL browser."
            return
    notes.text = "Anatomy page missing. Use the complete offline package."

func launch(scene):
    var pid := OS.create_process(OS.get_executable_path(),["--path",ProjectSettings.globalize_path("res://"),scene])
    notes.text = "Refresh after closing the exercise." if pid > 0 else "Could not start exercise."

func refresh(export_csv:bool):
    var root := ProjectSettings.globalize_path("res://../../").simplify_path()
    var python := OS.get_environment("OMEGA_PYTHON")
    if OS.get_name()=="Windows" or python.is_empty():
        python = root.path_join("workers/mechanics/python/python.exe")
    var args := ["-I","-B",root.path_join("build/scripts/reports.py")]
    if export_csv: args.append("--csv")
    var output := []
    list.clear()
    if OS.execute(python,args,output)!=0 or output.is_empty():
        notes.text = "Report unavailable. Check Python and the live data folder."
        return false
    var rows = JSON.parse_string(output[0])
    if not rows is Array:
        notes.text = "Report could not be read."
        return false
    for data in rows:
        var line = data.session.left(10)+"     "+data.mode.to_upper()+"     "+data.status
        if data.get("worker_p95_ms") != null:
            line += "     %.2f s     Worker p95 %.2f ms" % [data.seconds,data.worker_p95_ms]
            line += "     Peak %.3f N" % data.peak_n if data.peak_n != null else "     %d placed" % data.placed
        list.add_item(line)
    notes.text = "No live sessions yet." if rows.is_empty() else "Showing up to 30 latest sessions. Forces are uncalibrated."
    if export_csv:
        notes.text = "Saved sessions.csv in "+ ("%LOCALAPPDATA%/Omega/VirtualOT" if OS.get_name()=="Windows" else "out")
    return true
