extends RefCounted
# Millimetres. Layer 0 is fixed. Structural, face and body diagonals.
var p := PackedVector3Array()
var v := PackedVector3Array()
var force := PackedVector3Array()
var first := PackedInt32Array()
var second := PackedInt32Array()
var rest := PackedFloat32Array()
var indent := 0.0
var interior := 0.0

func _init():
    for k in 4:
        for j in 11:
            for i in 17:
                var n := p.size()
                p.append(Vector3((i-8)*8,(k-3)*8,(j-5)*8))
                if k == 0:
                    continue
                for a in range(-1,2):
                    for b in range(-1,2):
                        for c in range(-1,1):
                            var m := n+a+17*b+187*c
                            if m>=n or i+a<0 or i+a>16 or j+b<0 or j+b>10:
                                continue
                            first.append(n)
                            second.append(m)
                            rest.append(p[n].distance_to(p[m]))
    v.resize(p.size())
    force.resize(p.size())

func height(x:float,z:float) -> float:
    var u := clampf(x/8+8,0,15.999)
    var w := clampf(z/8+5,0,9.999)
    var n := 561+floori(u)+17*floori(w)
    return lerpf(lerpf(p[n].y,p[n+1].y,u-floor(u)),lerpf(p[n+17].y,p[n+18].y,u-floor(u)),w-floor(w))

func step(tips:PackedVector3Array):
    force.fill(Vector3.ZERO)
    for n in first.size():
        var i := first[n]
        var j := second[n]
        var d := p[j]-p[i]
        var f := d*(740.0*(1.0-rest[n]/maxf(.001,d.length())))
        force[i] += f
        force[j] -= f
    indent = 0
    interior = 0
    for i in range(187,748):
        if i>=561:
            for tip:Vector3 in tips:
                var delta := p[i]-tip
                var d := delta.x*delta.x+delta.z*delta.z
                if d<196:
                    force[i].y -= 14000*maxf(0,delta.y-d/28)
        v[i] = .9*(v[i]+force[i]/240)
        p[i] += v[i]/240
        if i>=561:
            indent = maxf(indent,-p[i].y)
        else:
            interior = maxf(interior,absf(p[i].y+(16 if i<374 else 8)))
