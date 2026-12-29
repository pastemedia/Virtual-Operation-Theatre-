extends Control

const MINT := Color("43e0cb")
const AMBER := Color("ffbe73")
const FG := Color("edf5ff")
const DIM := Color("a8bed4")
const CHANNELS := ["heart_per_min", "resp_per_min", "systolic_mmHg", "diastolic_mmHg", "oxygen_fraction"]
var child := {}
var stream: FileAccess
var buffer := PackedByteArray()
var session := ""
var state := "Connecting"
var pending := "hello"
var sequence := 0
var tick := 0
var sent := 0
var next_health_check := 0
var next_step := 0
var values: Array = []
var points := [-0.05, 0.0, 0.05, 0.0]
var paths := [PackedVector2Array(), PackedVector2Array()]
var delay_ms := 0
var started := 0
var wall_ms := 0
var want_pause := false
var stopping := false
var closing := false
var auto_test := false
var resumed := false
var beads: Array = [-.034,.016,.034,.016]
var grips: Array = ["free","free"]
var blocked := false
var offsets: Array = []
var opening := 0.0
var peak := 0.0
var completed := 0
var dwell := 0
var samples: Array[int] = []
var stages := [[], [], [], []]
const PAIRS = [[.034,.016],[.018,0.],[.034,-.016]]
const RADIUS := .005
const HOLD := 10
var fault_text := ""
var play := Button.new()
var stop := Button.new()

func _ready():
    get_tree().auto_accept_quit = false
    auto_test = OS.get_cmdline_user_args().has("--live-check")
    for b in [play, stop]:
        add_child(b)
        b.custom_minimum_size = Vector2(148, 46)
        b.focus_mode = Control.FOCUS_NONE
        b.add_theme_font_size_override("font_size", 16)
        b.add_theme_color_override("font_color", Color("082132"))
        for key in ["normal", "hover", "pressed", "disabled"]:
            var box := StyleBoxFlat.new()
            box.set_corner_radius_all(7)
            var base := MINT if b == play else DIM
            box.bg_color = base.lightened(.15) if key == "hover" else base
            if key == "disabled":
                box.bg_color = Color("1a364d")
            b.add_theme_stylebox_override(key, box)
    play.position = Vector2(748, 610)
    stop.position = Vector2(910, 610)
    play.pressed.connect(toggle)
    stop.pressed.connect(end_session)
    connect_workers()

func connect_workers():
    var root := ProjectSettings.globalize_path("res://../../").simplify_path()
    var python := OS.get_environment("OMEGA_PYTHON")
    if OS.get_name() == "Windows":
        python = root.path_join("workers/mechanics/python/python.exe")
    var adapter := root.path_join("build/scripts/live.py")
    if not FileAccess.file_exists(python) or not FileAccess.file_exists(adapter):
        fail("Live runtime missing. Check the kit path.")
        return
    child = OS.execute_with_pipe(python, ["-I", "-B", adapter], false)
    if child.is_empty():
        fail("Could not start the live adapter.")
        return
    stream = child.stdio
    sent = Time.get_ticks_msec()
    refresh()

func refresh():
    if auto_test and DisplayServer.get_name() == "headless":
        return
    play.disabled = state not in ["Live", "Paused"] or stopping
    play.text = "Pause" if state == "Live" else "Resume"
    stop.text = "Exit" if state in ["Finished", "Fault"] else "End session"
    stop.disabled = stopping and state not in ["Finished", "Fault"]
    queue_redraw()

func toggle():
    if state == "Live":
        want_pause = true
    elif state == "Paused" and pending.is_empty():
        send("resume")

func end_session():
    if state in ["Finished", "Fault"]:
        get_tree().quit()
        return
    stopping = true
    refresh()

func _notification(what):
    if what == NOTIFICATION_APPLICATION_FOCUS_OUT and not auto_test and state == "Live":
        want_pause = true
    if what == NOTIFICATION_WM_CLOSE_REQUEST:
        closing = true
        end_session()

func fail(reason: String):
    state = "Fault"
    fault_text = reason.left(86)
    values.clear()
    if not child.is_empty() and OS.is_process_running(child.pid):
        OS.kill(child.pid)
    refresh()
    if auto_test or closing:
        printerr("LIVE FAILURE ", reason)
        get_tree().quit(1)

func send(action: String):
    sequence += 1
    var msg := {"session":session, "id":sequence, "action":action}
    if action == "step":
        if auto_test:
            var delta = [[1,1],[1,-1],[-1,-1],[-1,1],[0,0]][floori(tick/20.0)]
            msg.axes = [delta[0],delta[1],-delta[0],delta[1]] if tick%20 < 10 else [0,0,0,0]
            var grasp := int(tick >= 10 and tick < 57)
            msg.axes.append_array([grasp,grasp])
        else:
            msg.axes = [int(Input.is_key_pressed(KEY_D))-int(Input.is_key_pressed(KEY_A)),
                int(Input.is_key_pressed(KEY_W))-int(Input.is_key_pressed(KEY_S)),
                int(Input.is_key_pressed(KEY_RIGHT))-int(Input.is_key_pressed(KEY_LEFT)),
                int(Input.is_key_pressed(KEY_UP))-int(Input.is_key_pressed(KEY_DOWN)),
                int(Input.is_key_pressed(KEY_E)),int(Input.is_key_pressed(KEY_ENTER))]
    pending = action
    sent = Time.get_ticks_msec()
    if not stream.store_buffer((JSON.stringify(msg)+"\n").to_utf8_buffer()):
        fail("Command pipe unavailable")

func accept(msg):
    if not msg is Dictionary or msg.get("id") != sequence or pending.is_empty():
        fail("Unexpected response")
        return
    if msg.get("kind") == "fault":
        fail(str(msg.get("message", "Worker fault")))
        return
    var kind = msg.get("kind")
    if pending == "hello":
        if kind != "ready" or msg.get("protocol") != 4 or msg.get("pairs") != PAIRS or msg.get("hold") != HOLD or msg.get("radius") != RADIUS or msg.get("channels") != CHANNELS or msg.get("ns") != 0 or str(msg.get("session","")).length() != 32:
            fail("Incompatible worker handshake")
            return
        session = msg.session
        print("LIVE READY ", session)
        started = Time.get_ticks_msec()
        state = "Live"
    else:
        var expected = {"pause":"paused", "resume":"running", "step":"frame", "stop":"stopped"}
        var expected_ns := (tick + int(pending == "step")) * 20000000
        if msg.get("session") != session or kind != expected.get(pending) or msg.get("ns") != expected_ns:
            fail("Session or clock mismatch")
            return
        match kind:
            "paused":
                state = "Paused"
                want_pause = false
            "running":
                state = "Live"
                resumed = true
            "stopped":
                state = "Finished"
                if auto_test:
                    if tick != 100 or not resumed or completed != 3 or grips != ["placed","placed"] or peak < 12.0 or opening > .1:
                        fail("Incomplete live test")
                        return
                    samples.sort()
                    for series in stages:
                        series.sort()
                    print("STAGES ", JSON.stringify({"session":session,"windows":samples.size(),
                        "sofa_p95":stages[0][94],"pulse_p95":stages[1][94],
                        "record_p95":stages[2][94],"other_p95":stages[3][94]}))
                    print("TIMING ", JSON.stringify({"p50_ms":samples[49],"p95_ms":samples[94],"p99_ms":samples[98],"wall_ms":wall_ms}))
                    print("LIVE PASS ", session, " 100 windows, 2 s, pause/resume, five channels")
                if auto_test or closing:
                    get_tree().quit()
            "frame":
                if not msg.get("edge") is Array or msg.edge.size() != 34 or not msg.get("xy") is Array or not msg.get("values") is Array or msg.xy.size() != 4 or msg.values.size() != 5:
                    fail("Incomplete sample")
                    return
                var transfer = msg.get("transfer")
                if not transfer is Dictionary or not transfer.get("beads") is Array or transfer.beads.size()!=4 or not transfer.get("states") is Array or transfer.states.size()!=2 or not transfer.get("blocked") is bool:
                    fail("Missing bead state")
                    return
                for mode in transfer.states:
                    if mode not in ["free","contact","held","placed"]:
                        fail("Invalid grip state")
                        return
                beads = transfer.beads
                grips = transfer.states
                blocked = transfer.blocked
                for value in msg.xy + msg.values + msg.edge + beads:
                    if typeof(value) not in [TYPE_FLOAT, TYPE_INT] or not is_finite(float(value)):
                        fail("Invalid numeric sample")
                        return
                for displacement in msg.edge:
                    if abs(displacement) > .012:
                        fail("Pad displacement outside envelope")
                        return
                offsets = msg.edge
                opening = 0.0
                for j in 17:
                    opening = maxf(opening,1000.0*(offsets[j+17]-offsets[j]))
                peak = maxf(peak,opening)
                points = msg.xy
                values = msg.values
                tick += 1
                if typeof(msg.get("completed")) != TYPE_FLOAT or typeof(msg.get("dwell")) != TYPE_FLOAT or msg.completed != floor(msg.completed) or msg.dwell != floor(msg.dwell) or msg.completed < completed or msg.completed > mini(completed+1,PAIRS.size()) or msg.dwell < 0 or msg.dwell >= HOLD:
                    fail("Invalid phantom response")
                    return
                completed = int(msg.completed)
                dwell = int(msg.dwell)
                for i in 2:
                    var point := Vector2(378+points[2*i]*2950, 344-points[2*i+1]*2950)
                    paths[i].append(point)
                    if paths[i].size() > 90:
                        paths[i].remove_at(0)
                delay_ms = Time.get_ticks_msec() - sent
                if auto_test:
                    var parts = msg.get("stage_ms")
                    if not parts is Array or parts.size() != 3:
                        fail("Missing timing components")
                        return
                    var residual := float(delay_ms)
                    for i in range(3):
                        if not parts[i] is float or not is_finite(parts[i]) or parts[i] < 0:
                            fail("Invalid timing component")
                            return
                        stages[i].append(parts[i])
                        residual -= parts[i]
                    stages[3].append(maxf(0, residual))
                    samples.append(delay_ms)
                wall_ms = Time.get_ticks_msec() - started
                next_step = sent + 20
    pending = ""
    refresh()

func _process(_delta):
    if state in ["Fault","Finished"] or child.is_empty():
        return
    var now := Time.get_ticks_msec()
    var available := stream.get_length()
    if available > 2048 or buffer.size()+available > 2048:
        fail("Oversized response")
        return
    if available > 0:
        buffer.append_array(stream.get_buffer(available))
        var split := buffer.find(10)
        if split >= 0:
            var line := buffer.slice(0,split).get_string_from_utf8()
            buffer = buffer.slice(split+1)
            accept(JSON.parse_string(line))
    if state in ["Fault","Finished"]:
        return
    now = Time.get_ticks_msec()
    # A fresh reply is already a liveness signal. Only query the OS on a stall.
    if available > 0:
        next_health_check = now + 250
    elif now >= next_health_check:
        next_health_check = now + 250
        if not OS.is_process_running(child.pid):
            var detail: FileAccess = child.stderr
            var error := detail.get_buffer(mini(1024, detail.get_length())).get_string_from_utf8()
            if not error.is_empty():
                printerr(error)
            fail("Adapter exited before shutdown")
            return
    if not pending.is_empty():
        if now-sent > (90000 if pending=="hello" else 15000):
            fail("Worker timeout. Session incomplete.")
        return
    if stopping or (auto_test and tick == 100):
        send("stop")
    elif state == "Live" and (want_pause or (auto_test and tick == 25 and not resumed)):
        send("pause")
    elif state == "Paused" and auto_test:
        send("resume")
    elif state == "Live" and now >= next_step:
        send("step")

func label_at(x, y, text, size_px, tint):
    draw_string(ThemeDB.fallback_font, Vector2(x,y), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_px, tint)

func _draw():
    draw_rect(Rect2(0,0,size.x,size.y),Color("091725"))
    label_at(45,43,"OMEGA    /    VIRTUAL OT                                         ENGINEERING    5.1",15,MINT)
    label_at(44,93,"Two-hand bead transfer",37,FG)
    label_at(753,44,"SESSION",13,DIM)
    label_at(753,85,state,24,AMBER if state != "Live" else MINT)
    label_at(942,44,"VIRTUAL TIME",13,DIM)
    label_at(942,85,"%.2f s" % (tick*.02),24,FG)
    draw_rect(Rect2(44,126,668,446),Color("10283c"))
    draw_rect(Rect2(732,126,344,446),Color("10283c"))
    label_at(65,158,"SOFA    /    HOLD EACH PAIR FOR 0.20 s",16,DIM)
    label_at(557,158,("%d / 3  aligned" % completed),16,MINT)
    # Raised silicone insert with a central practice seam.
    for layer in 5:
        var pad := StyleBoxFlat.new()
        pad.bg_color = [Color("081b2c"),Color("365167"),Color("203c52"),Color("763e48"),Color("ac6265")][layer]
        pad.set_corner_radius_all(45-layer*3)
        draw_style_box(pad,Rect2(160+layer*4,206+layer*4,436-layer*8,276-layer*8))
    var edges := [PackedVector2Array(),PackedVector2Array()]
    for side in 2:
        for j in 17:
            var dx: float = offsets[side*17+j] if offsets.size()==34 else 0.0
            var x := 378+2950*((2*side-1)*.003+dx)
            var y := 344+2950*(j-8)*.004
            edges[side].append(Vector2(x,y))
            if j%2 == 0:
                var outer := Vector2(378+(2*side-1)*118,y)
                draw_line(Vector2(x,y),outer,Color("eaac9939"),1.5,true)
    edges[1].reverse()
    draw_colored_polygon(edges[0]+edges[1],Color("512639"))
    for edge in edges:
        draw_polyline(edge,Color("edaa95"),4,true)
    label_at(235,196,"Added width   %.1f mm     Peak   %.1f mm" % [opening,peak],15,FG)
    for i in range(-10,11):
        for j in range(-6,7):
            draw_circle(Vector2(378+i*29.5,344+j*29.5),1.3,Color("c1dff65a"))
    for index in PAIRS.size():
        for side in 2:
            var center := Vector2(378+(2*side-1)*PAIRS[index][0]*2950,344-PAIRS[index][1]*2950)
            var tint := MINT if side == 0 else AMBER
            var active := index == completed and state != "Fault"
            draw_circle(center, RADIUS*2950, Color("142435") if active else Color("7d424e"))
            draw_arc(center,RADIUS*2950,0,TAU,44,tint if active else Color("dfaba4"),2,true)
            if index < completed:
                draw_circle(center,6,tint)
            elif active and dwell > 0:
                draw_arc(center,21,-PI/2,-PI/2+TAU*dwell/HOLD,48,tint,4,true)
    for side in 2:
        var bead := Vector2(378+beads[2*side]*2950,344-beads[2*side+1]*2950)
        var tint := MINT if side==0 else AMBER
        draw_circle(bead+Vector2(1,3),15,Color("40232b"))
        draw_circle(bead,14,tint)
        draw_circle(bead,8,Color("173244"))
        draw_circle(bead+Vector2(-7,-8),2.5,FG)
        if grips[side]=="held":
            draw_arc(bead,19,0,TAU,36,tint,2,true)
    for i in 2:
        var color := MINT if i==0 else AMBER
        var p := Vector2(378+points[i*2]*2950,344-points[i*2+1]*2950)
        if paths[i].size() > 1:
            draw_polyline(paths[i],Color(color,.5),3,true)
        var port := Vector2(86 if i==0 else 670,498)
        var shaft := p.lerp(port,minf(1.,16/maxf(1.,p.distance_to(port))))
        draw_line(port,shaft,Color("172736"),10,true)
        draw_line(port,shaft,Color("afc5d5"),5,true)
        draw_line(port,shaft,Color("edf6fa"),1,true)
        draw_arc(p,10,0,TAU,48,FG,2,true)
        draw_circle(p,4,color)
        label_at(p.x+14,p.y-10,"A" if i==0 else "B",15,color)
        label_at(65+i*322,552,("A   WASD  +  E" if i==0 else "B   Arrows  +  Enter")+"    /    "+str(grips[i]).to_upper(),15,color)
    label_at(754,158,"PULSE    /    INDEPENDENT",16,DIM)
    var data := ["—","—","—","—"]
    if values.size()==5:
        data = ["%.1f"%values[0],"%.1f"%values[1],"%.1f / %.1f"%[values[2],values[3]],"%.2f"%(values[4]*100)]
    for i in 4:
        var y := 200+i*93
        draw_line(Vector2(754,y-23),Vector2(1054,y-23),Color("29455e"))
        label_at(754,y,["Heart rate  ·  bpm","Respiration  ·  breaths/min","Blood pressure  ·  mmHg","Oxygen saturation  ·  %"][i],15,DIM)
        label_at(754,y+45,data[i],31,FG)
    if state == "Fault":
        label_at(46,625,fault_text,14,AMBER)
    else:
        label_at(46,625,"%d committed frames     /     %d ms last reply     /     %.2f× session speed" % [tick,delay_ms,tick*20.0/max(1,wall_ms)],16,FG)
    var hint := "Hold E and Enter at the top beads. Carry both via the middle rings, then release below."
    if blocked:
        hint = "Contact blocked movement. Separate the tips to continue."
    elif grips == ["placed","placed"]:
        hint = "Both beads placed. Finish the alignment holds." if completed < 3 else "Transfer complete. Both beads placed and all three pairs aligned."
    label_at(46,660,hint,15,AMBER if blocked else DIM)
