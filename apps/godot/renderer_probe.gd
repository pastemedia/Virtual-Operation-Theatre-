extends SceneTree

# Read the rendered framebuffer twice. A stale image cannot satisfy both checks.
func _initialize():
    call_deferred("run_probe")

func run_probe():
    if DisplayServer.get_name() == "headless":
        printerr("Renderer probe requires a display")
        quit(2)
        return
    RenderingServer.set_default_clear_color(Color.BLACK)
    var camera := Camera3D.new()
    camera.position.z = 3
    root.add_child(camera)
    camera.make_current()
    var cube := MeshInstance3D.new()
    cube.mesh = BoxMesh.new()
    var material := StandardMaterial3D.new()
    material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
    cube.material_override = material
    root.add_child(cube)
    for target in [Color.RED, Color.GREEN]:
        material.albedo_color = target
        await RenderingServer.frame_post_draw
        await RenderingServer.frame_post_draw
        var image := root.get_texture().get_image()
        if image == null or image.is_empty():
            printerr("Renderer returned no image")
            quit(3)
            return
        var center := image.get_pixelv(image.get_size() / 2)
        if (abs(center.r-target.r) > 0.1 or abs(center.g-target.g) > 0.1 or center.b > 0.1):
            printerr("Unexpected center pixel ", center)
            quit(4)
            return
        if image.get_pixel(4,4).v > 0.1:
            printerr("Background check failed")
            quit(5)
            return
    # Measure animated frame intervals separately from synchronous readbacks.
    var intervals: Array[int] = []
    for i in range(65):
        cube.rotate_y(0.04)
        var start := Time.get_ticks_usec()
        await RenderingServer.frame_post_draw
        if i >= 5:
            intervals.append(Time.get_ticks_usec() - start)
    print("OMEGA_RENDER ", JSON.stringify({
        "adapter": RenderingServer.get_video_adapter_name(),
        "api": RenderingServer.get_video_adapter_api_version(),
        "driver": RenderingServer.get_current_rendering_driver_name(),
        "display": DisplayServer.get_name(),
        "intervalsUs": intervals,
        "verifiedFrames": 2
    }))
    quit(0)
