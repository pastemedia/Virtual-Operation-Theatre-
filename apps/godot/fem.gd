extends "res://scope.gd"

const CHANNELS := ["heart_per_min","resp_per_min","systolic_mmHg","diastolic_mmHg","oxygen_fraction"]
var child := {}
var stream:FileAccess
var buffer := PackedByteArray()
var uid := ""
var pending := "hello"
var seq := 0
var tick := 0
var sent := 0
var paused := false
var closing := false
var fault := ""
var auto := false
var resumed := false
var force_n := [0.,0.]
var peak := [0.,0.]
var vitals:Array = []
var original := Volume.new()
var planned := PackedVector3Array()
var planned_held := []
var meters := Control.new()
var grid := ImmediateMesh.new()
var grid_material := StandardMaterial3D.new()

func surface_grid():
    grid.clear_surfaces()
    grid.surface_begin(Mesh.PRIMITIVE_LINES,grid_material)
    for row in range(1,10):
        for col in range(1,16):
            var n := 561+row*17+col
            for stride in [1,17]:
                if (stride==1 and col==15) or (stride==17 and row==9): continue
                grid.surface_add_vertex(pad.p[n]+Vector3.UP*.15)
                grid.surface_add_vertex(pad.p[n+stride]+Vector3.UP*.15)
    grid.surface_end()


func _ready():
    reset()
    setup()
    get_viewport().msaa_3d=Viewport.MSAA_DISABLED
    angles=Vector2(0,.27)
    radius=184
    section.visible=true
    var wire:=MeshInstance3D.new()
    grid_material.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
    grid_material.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
    grid_material.albedo_color=Color("ffe6cf55")
    wire.mesh=grid
    add_child(wire)
    surface_grid()
    update_surface()
    auto=OS.get_cmdline_user_args().has("--fem-check")
    get_tree().auto_accept_quit=false
    status.get_parent().add_child(meters)
    meters.mouse_filter=Control.MOUSE_FILTER_IGNORE
    meters.draw.connect(draw_meters)
    var root:=ProjectSettings.globalize_path("res://../../").simplify_path()
    var python:=OS.get_environment("OMEGA_PYTHON")
    if OS.get_name()=="Windows":
        python=root.path_join("workers/mechanics/python/python.exe")
    if not FileAccess.file_exists(python):
        fail("Missing private interpreter")
        return
    child=OS.execute_with_pipe(python,["-I","-B",root.path_join("build/scripts/live.py"),"--fem"],false)
    if child.is_empty():
        fail("Adapter unavailable")
        return
    stream=child.stdio
    sent=Time.get_ticks_msec()

func draw_meters():
    var font:=ThemeDB.fallback_font
    meters.draw_rect(Rect2(0,78,1120,52),Color("071825f5"))
    for i in 2:
        var x:=18+i*175
        meters.draw_string(font,Vector2(x,99),"%s   %.3f N" % ["A" if i==0 else "B",force_n[i]],HORIZONTAL_ALIGNMENT_LEFT,-1,15,COLORS[i])
        meters.draw_rect(Rect2(x,108,150,6),Color("36485a"))
        meters.draw_rect(Rect2(x,108,150*clampf(force_n[i]/.35,0,1),6),COLORS[i])
    if vitals.size()==5:
        var names:=["PULSE   /   HR","RESP","BP   ·   mmHg","SpO₂","SIM TIME"]
        var values:=["%.1f bpm"%vitals[0],"%.1f /min"%vitals[1],"%.1f / %.1f"%[vitals[2],vitals[3]],"%.2f%%"%(vitals[4]*100),"%.2f s"%(tick*.02)]
        for i in 5:
            var x:=385+i*148
            meters.draw_string(font,Vector2(x,96),names[i],HORIZONTAL_ALIGNMENT_LEFT,-1,12,Color("a4c5d2"))
            meters.draw_string(font,Vector2(x,119),values[i],HORIZONTAL_ALIGNMENT_LEFT,-1,17,Color.WHITE)

func _input(event):
    if event is InputEventKey and event.keycode==KEY_R: return
    super._input(event)

func _notification(what):
    if what==NOTIFICATION_WM_CLOSE_REQUEST:
        if fault!="": get_tree().quit(1)
        closing=true
    if what==NOTIFICATION_APPLICATION_FOCUS_OUT and not auto: stopped=true

func fail(reason:String):
    fault=reason.left(95)
    vitals.clear()
    force_n=[0.,0.]
    meters.queue_redraw()
    printerr("FEM FAILURE ",fault)
    if not child.is_empty() and OS.is_process_running(child.pid): OS.kill(child.pid)
    if auto or closing: get_tree().quit(1)

func send(action:String):
    seq+=1
    var msg:={"action":action,"session":uid,"id":seq}
    if action=="step":
        var old:=tips.duplicate()
        var grips:=held.duplicate()
        if auto:
            for i in 2:
                var k:=tick+1-i*10
                # Move clear of the bead, compress, slide, then unload.
                var approach:=clampf(k/15.,0,1)
                var slide:=clampf((k-30)/10.,0,1)
                tips[i].x=(2*i-1)*(36-12*approach-6*slide)
                tips[i].z=-21+7*approach
                tips[i].y=clampf(maxf(12-.6*k,-6+.6*(k-40)),-6,12)
        else:
            move_tips(commands(),.02)
        planned=tips.duplicate()
        planned_held=held.duplicate()
        tips=old
        held=grips
        msg.axes=[planned[0].x,planned[0].y,planned[0].z,planned[1].x,planned[1].y,planned[1].z]
    pending=action
    sent=Time.get_ticks_msec()
    if not stream.store_buffer((JSON.stringify(msg)+"\n").to_utf8_buffer()): fail("Command failed")

func accept(msg):
    if not msg is Dictionary or msg.get("id")!=seq or pending=="":
        fail("Unexpected reply")
        return
    if msg.get("kind")=="fault":
        fail(str(msg.get("message","Worker fault")))
        return
    var expected={"hello":"ready","step":"frame","pause":"paused","resume":"running","stop":"stopped"}
    if msg.get("kind")!=expected[pending] or msg.get("ns")!=(tick+int(pending=="step"))*20000000:
        fail("Timing or protocol error")
        return
    if pending=="hello":
        if msg.get("protocol")!=5 or msg.get("channels")!=CHANNELS or str(msg.get("session","")).length()!=32:
            fail("Incompatible adapter")
            return
        uid=msg.session
        print("FEM READY ",uid)
    elif msg.get("session")!=uid:
        fail("Stale session")
        return
    elif pending=="step":
        if not msg.get("mesh") is String or not msg.get("force") is Array or msg.force.size()!=2 or not msg.get("values") is Array or msg.values.size()!=5:
            fail("Incomplete sample")
            return
        for x in msg.force+msg.values+[msg.get("min_j")]:
            if typeof(x)!=TYPE_FLOAT or not is_finite(x):
                fail("Bad measurement")
                return
        var raw:=Marshalls.base64_to_raw(msg.mesh)
        if raw.size()!=4488 or msg.min_j<=.05 or msg.values[4]<0 or msg.values[4]>1 or msg.force.min()<0 or msg.force.max()>=10:
            fail("Invalid geometry or measurements")
            return
        var mesh_points:=original.p.duplicate()
        pad.indent=0
        pad.interior=0
        for i in 748:
            var d:=Vector3(raw.decode_s16(i*6),raw.decode_s16(i*6+2),raw.decode_s16(i*6+4))*.001
            if d.abs()[d.abs().max_axis_index()]>20 or (i<187 and d!=Vector3.ZERO):
                fail("Mesh outside permitted bounds")
                return
            mesh_points[i]+=d
            if i>=561: pad.indent=maxf(pad.indent,-d.y)
            else: pad.interior=maxf(pad.interior,absf(d.y))
        pad.p=mesh_points
        tips=planned
        held=planned_held
        settle(.02)
        force_n=msg.force
        vitals=msg.values
        for i in 2: peak[i]=maxf(peak[i],force_n[i])
        tick+=1
        update_surface()
        surface_grid()
        meters.queue_redraw()
    elif pending=="pause": paused=true
    elif pending=="resume":
        paused=false
        resumed=true
    elif pending=="stop":
        if auto and (tick!=100 or peak.min()<.01 or force_n.max()>.001 or pad.indent>.05 or not resumed):
            fail("Contact or recovery check failed")
            return
        print("FEM STOP ",uid," frames ",tick," peak N ",peak)
        get_tree().quit()
    pending=""

func poll():
    var n:=stream.get_length()
    if n+buffer.size()>8192:
        fail("Frame too large")
        return
    if n>0:
        buffer.append_array(stream.get_buffer(n))
        var end:=buffer.find(10)
        if end>=0:
            var line:=buffer.slice(0,end).get_string_from_utf8()
            buffer=buffer.slice(end+1)
            accept(JSON.parse_string(line))
            return
    if not OS.is_process_running(child.pid):
        fail("Adapter stopped")
        return
    var elapsed:=Time.get_ticks_msec()-sent
    if pending!="":
        if elapsed>(90000 if pending=="hello" else 15000): fail("Timeout")
    elif closing or (auto and tick==100): send("stop")
    elif auto and tick==35 and not resumed: send("resume" if paused else "pause")
    elif stopped!=paused: send("pause" if stopped else "resume")
    elif not paused and elapsed>=20: send("step")

func _process(_delta):
    if fault=="": poll()
    refresh_scene()
    for i in 2:
        tools[i].look_at(Vector3(200*i-100,60,0))
    status.text=status.text.replace("DEPTH LAB    0.8","LIVE FEM    0.9").replace("R to reset","Pulse separate")
    if auto: status.text="OMEGA    /    LIVE FEM    0.9      ·      Compression and sliding test\nSOFA   /   Normal reaction force                              Pulse   /   Independent synthetic observations"
    if uid=="": status.text="Connecting to SOFA and Pulse…"
    if fault!="": status.text="Session incomplete  /  "+fault
