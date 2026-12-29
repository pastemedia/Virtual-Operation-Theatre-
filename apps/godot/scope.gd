extends Node3D

const Volume = preload("res://volume.gd")
const COLORS = [Color("41eed3"),Color("ffaf44")]
var pad := Volume.new()
var cam := Camera3D.new()
var face := MeshInstance3D.new()
var tri := PackedInt32Array()
var tools: Array[Node3D] = []
var balls: Array[Node3D] = []
var tips := PackedVector3Array()
var beads := PackedVector3Array()
var held := [false,false]
var placed := [false,false]
var fall := [0.,0.]
var blocked := false
var stopped := false
var angles := Vector2(0,.58)
var focus := Vector3.ZERO
var radius := 172.0
var section := Control.new()
var status := Label.new()
var readings := Label.new()
var time_left := 0.0
var pad_material := StandardMaterial3D.new()

func reset():
    pad = Volume.new()
    tips = PackedVector3Array([Vector3(-36,12,-21),Vector3(36,12,-21)])
    beads = PackedVector3Array([Vector3(-36,3,-21),Vector3(36,3,-21)])
    held = [false,false]
    placed = [false,false]
    fall = [0.,0.]
    blocked = false
    stopped = false

func advance(inputs:Array):
    move_tips(inputs,1./240)
    pad.step(tips)
    settle(1./240)

func move_tips(inputs:Array,dt:float):
    var proposed := tips.duplicate()
    blocked = false
    for i in 2:
        var cmd:Vector4 = inputs[i]
        held[i] = cmd.w>0 and (held[i] or tips[i].distance_to(beads[i])<=5)
        proposed[i] = (tips[i]+Vector3(cmd.x*48,cmd.y*30,cmd.z*48)*dt).clamp(Vector3(-56,-6,-32),Vector3(56,36,32))
        var limit := 13. if held[i] else 10.
        if absf(proposed[i].z)<6 and proposed[i].y<limit:
            blocked = true
            if absf(tips[i].z)>=6:
                proposed[i].z=tips[i].z
            else:
                proposed[i].y=limit
    if proposed[0].distance_to(proposed[1])>=9:
        tips=proposed
    else:
        blocked=true

func settle(dt:float):
    for i in 2:
        if held[i]:
            beads[i]=tips[i]
            beads[i].y=maxf(beads[i].y,pad.height(beads[i].x,beads[i].z)+3)
            fall[i]=0.
        else:
            var level := 13. if absf(beads[i].z)<6 else pad.height(beads[i].x,beads[i].z)+3
            fall[i]-=980.*dt
            beads[i].y+=fall[i]*dt
            if beads[i].y<=level:
                beads[i].y=level
                fall[i]=0.
        placed[i]=not held[i] and fall[i]==0 and Vector2(beads[i].x-(72*i-36),beads[i].z-21).length()<=6

func part(parent:Node, geo:Mesh, pos:Vector3, color:Color, metal:=0.) -> MeshInstance3D:
    var obj:=MeshInstance3D.new()
    var material:=StandardMaterial3D.new()
    material.albedo_color=color
    material.metallic=metal
    material.roughness=.34
    obj.mesh=geo
    obj.material_override=material
    parent.add_child(obj)
    obj.position=pos
    return obj

func box(pos:Vector3, size:Vector3, color:Color):
    var geo:=BoxMesh.new()
    geo.size=size
    part(self,geo,pos,color)

func ring(pos:Vector3, r:float, width:float, color:Color) -> MeshInstance3D:
    var geo:=TorusMesh.new()
    geo.inner_radius=r-width
    geo.outer_radius=r+width
    return part(self,geo,pos,color)

func rod(parent:Node, pos:Vector3, r:float, length:float, color:Color) -> MeshInstance3D:
    var cyl:=CylinderMesh.new()
    cyl.top_radius=r
    cyl.bottom_radius=r
    cyl.height=length
    var obj:=part(parent,cyl,pos,color,.35)
    obj.rotation.x=PI/2
    return obj

func surface(start:int,du:int,dv:int,n:int,m:int):
    for j in m:
        for i in n:
            var a:=start+i*du+j*dv
            tri.append_array(PackedInt32Array([a,a+du,a+dv,a+du,a+du+dv,a+dv]))

func update_surface():
    var normals:=PackedVector3Array()
    normals.resize(748)
    for i in range(0,tri.size(),3):
        var a:=tri[i]
        var b:=tri[i+1]
        var c:=tri[i+2]
        var normal:Vector3=(pad.p[c]-pad.p[a]).cross(pad.p[b]-pad.p[a])
        normals[a]+=normal
        normals[b]+=normal
        normals[c]+=normal
    for i in normals.size():
        normals[i]=normals[i].normalized()
    var arrays:=[]
    arrays.resize(Mesh.ARRAY_MAX)
    arrays[Mesh.ARRAY_VERTEX]=pad.p
    arrays[Mesh.ARRAY_INDEX]=tri
    arrays[Mesh.ARRAY_NORMAL]=normals
    var skin:=ArrayMesh.new()
    skin.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
    face.mesh=skin

func setup():
    get_viewport().msaa_3d=Viewport.MSAA_2X
    add_child(cam)
    cam.fov=43
    cam.near=1
    var env:=Environment.new()
    env.background_mode=Environment.BG_COLOR
    env.background_color=Color("061620")
    env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color=Color("dfeeff")
    env.ambient_light_energy=.36
    cam.environment=env
    var light:=DirectionalLight3D.new()
    add_child(light)
    light.rotation_degrees=Vector3(-58,30,0)
    light.light_energy=.63
    light.shadow_enabled=true
    light.directional_shadow_max_distance=400
    var steel:=Color("aabfce")
    var dark:=Color("173042")
    box(Vector3(0,-35,0),Vector3(600,10,440),Color("104a52"))
    box(Vector3(0,-27,0),Vector3(184,9,120),steel)
    box(Vector3(0,-23,0),Vector3(179,6,115),dark)
    box(Vector3(0,-21,0),Vector3(138,6,88),steel)
    box(Vector3(0,4.5,0),Vector3(125,9,6),dark)
    box(Vector3(0,9,0),Vector3(125,1,6),steel)
    for j in range(-7,8):
        box(Vector3(8*j,9.6,0),Vector3(3,.2,4),dark)
    for s in [-1,1]:
        for z in [-48,48]:
            ring(Vector3(s*79,-19.5,z),4,.8,steel)
        for tick in range(-3,4):
            box(Vector3(s*67,-17.8,tick*10),Vector3(3,.5,1),dark)
    for i in 2:
        var x:=72*i-36
        ring(Vector3(x,.5,21),8,1,COLORS[i])
        ring(Vector3(x,.5,-21),7,.45,Color("934e4c"))
        balls.append(ring(beads[i],3.45,1.55,COLORS[i]))
        var shaft:=Node3D.new()
        add_child(shaft)
        tools.append(shaft)
        rod(shaft,Vector3(0,0,-85),2.45,154,steel)
        rod(shaft,Vector3(0,0,-11),2.7,6,COLORS[i])
        for s in [-1,1]:
            rod(shaft,Vector3(s*1.5,0,-4),.85,8,steel)
    surface(561,1,17,16,10)
    surface(0,17,1,10,16)
    surface(0,1,187,16,3)
    surface(170,187,1,3,16)
    surface(0,187,17,3,10)
    surface(16,17,187,10,3)
    add_child(face)
    pad_material.albedo_color=Color("b86862")
    pad_material.cull_mode=BaseMaterial3D.CULL_DISABLED
    face.material_override=pad_material
    var hud:=CanvasLayer.new()
    add_child(hud)
    for y in [0,621]:
        var bg:=ColorRect.new()
        bg.color=Color("071825ed")
        bg.size=Vector2(1120,79)
        bg.position.y=y
        bg.mouse_filter=Control.MOUSE_FILTER_IGNORE
        hud.add_child(bg)
    hud.add_child(section)
    section.position=Vector2(22,483)
    section.visible=false
    section.mouse_filter=Control.MOUSE_FILTER_IGNORE
    section.draw.connect(draw_section)
    for label in [status,readings]:
        hud.add_child(label)
        label.position=Vector2(24,12 if label==status else 633)
        label.add_theme_font_size_override("font_size",17)
        label.add_theme_color_override("font_color",Color("cff9f7"))
        label.mouse_filter=Control.MOUSE_FILTER_IGNORE

func draw_section():
    section.draw_rect(Rect2(0,0,302,115),Color("061723eb"))
    section.draw_string(ThemeDB.fallback_font,Vector2(18,23),"SECTION THROUGH TIP A",HORIZONTAL_ALIGNMENT_LEFT,-1,14)
    var row := roundi(5+tips[0].z/8)
    for k in 4:
        var path := PackedVector2Array()
        for i in 17:
            var pos := pad.p[187*k+17*row+i]
            path.append(Vector2(151+2*pos.x,48-2*pos.y))
        section.draw_polyline(path,[Color("667c95"),Color("5dc4be"),Color("7aedde"),Color("ffb09b")][k],2,true)
    var x := 151+2*tips[0].x
    section.draw_line(Vector2(x,34),Vector2(x,maxf(37,48-2*tips[0].y)),Color.WHITE,2,true)

func _input(event):
    if event is InputEventMouseMotion and event.button_mask&MOUSE_BUTTON_MASK_LEFT:
        if event.shift_pressed:
            focus=(focus-Vector3(event.relative.x,0,event.relative.y)*.18).clamp(Vector3(-55,0,-32),Vector3(55,0,32))
        else:
            angles=(angles+event.relative*Vector2(-.006,.005)).clamp(Vector2(-1.35,.04),Vector2(1.35,1.24))
    if event is InputEventMouseButton and event.pressed:
        if event.button_index==MOUSE_BUTTON_WHEEL_UP: radius=maxf(75,radius*.9)
        if event.button_index==MOUSE_BUTTON_WHEEL_DOWN: radius=minf(265,radius/.9)
        if event.double_click:
            angles=Vector2(0,.58)
            focus=Vector3.ZERO
            radius=172
    if event is InputEventKey and event.pressed and not event.echo:
        if event.keycode==KEY_SPACE: stopped=not stopped
        if event.keycode==KEY_C: section.visible=not section.visible
        if event.keycode==KEY_R: reset()

func _notification(what):
    if what==NOTIFICATION_APPLICATION_FOCUS_OUT: stopped=true

func key(code):
    return int(Input.is_key_pressed(code))

func commands():
    return [Vector4(key(KEY_D)-key(KEY_A),key(KEY_Q)-key(KEY_Z),key(KEY_S)-key(KEY_W),key(KEY_E)),
              Vector4(key(KEY_RIGHT)-key(KEY_LEFT),key(KEY_U)-key(KEY_J),key(KEY_DOWN)-key(KEY_UP),key(KEY_ENTER))]

func _process(delta):
    var cmd=commands()
    if not stopped:
        time_left+=minf(.08,delta)
        while time_left>=1./240:
            advance(cmd)
            time_left-=1./240
        update_surface()
    refresh_scene()

func refresh_scene():
    if section.visible: section.queue_redraw()
    cam.position=focus+radius*Vector3(sin(angles.x)*sin(angles.y),cos(angles.y),cos(angles.x)*sin(angles.y))
    cam.look_at(focus)
    for i in 2:
        balls[i].position=beads[i]
        tools[i].position=tips[i]
        tools[i].look_at(Vector3(180*i-90,58,58))
        for j in 2:
            tools[i].get_child(j+2).rotation.y=(2*j-1)*(.04 if held[i] else .31)
    var goal:="Lift above 13 mm, cross the bridge and release in the matching rings."
    if blocked: goal="Blocked. Lift or separate the tips."
    if placed[0] and placed[1]: goal="Both beads placed."
    if stopped: goal="Paused. Press Space to resume."
    status.text="OMEGA    /    DEPTH LAB    0.8          "+goal+"\nDrag to orbit    ·    Shift-drag to pan    ·    Wheel to zoom    ·    Double-click to centre    ·    Space to pause    ·    R to reset    ·    C cutaway"
    readings.text="A   WASD   Q/Z lift/lower   E grip     %.1f mm %s          B   Arrows   U/J lift/lower   Enter grip     %.1f mm %s" % [tips[0].y,"HELD" if held[0] else "",tips[1].y,"HELD" if held[1] else ""]
    readings.text+="\nIndentation   %.2f mm          Interior shift   %.2f mm          Synthetic practice only" % [absf(pad.indent),pad.interior]

func exercise(n:int,dy:float,dz:float,g:float):
    var cmd:=Vector4(0,dy,dz,g)
    for i in n: advance([cmd,cmd])

func _ready():
    reset()
    if OS.get_cmdline_user_args().has("--depth-check"):
        set_process(false)
        for obj in [face,cam,status,readings,section]: obj.free()
        exercise(20,0,0,1)
        var ok:bool=not held[0]
        exercise(72,-1,0,1)
        ok=ok and held[0] and held[1]
        exercise(100,0,1,1)
        ok=ok and blocked
        exercise(104,1,0,1)
        exercise(roundi((21-tips[0].z)/.2),0,1,1)
        exercise(100,0,0,0)
        ok=ok and placed[0] and placed[1]
        for i in 480: pad.step(PackedVector3Array([Vector3(-32,-6,16)]))
        print("Indentation ",pad.indent," interior ",pad.interior)
        ok=ok and absf(pad.indent-5.5524)<.01 and absf(pad.interior-2.2617)<.01
        for i in 960: pad.step(PackedVector3Array())
        ok=ok and pad.indent<.01 and pad.interior<.01
        print("DEPTH PASS" if ok else "DEPTH FAILURE")
        get_tree().quit(0 if ok else 1)
        return
    setup()
    print("DEPTH READY")
    update_surface()
