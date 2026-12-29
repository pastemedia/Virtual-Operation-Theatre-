"""Synthetic SI-unit tetrahedral lab. Tip coordinates on the pipe are mm."""
import base64
import itertools
import json
import os
from pathlib import Path
import sys

PLUGINS = ["Sofa.Component.Topology.Container.Dynamic", "Sofa.Component.Constraint.Projective",
           "Sofa.Component.SolidMechanics.FEM.Elastic"]


def topology(np):
    rest = np.array([(i-8,k-3,j-5) for k in range(4) for j in range(11)
                     for i in range(17)],dtype=float)*.008
    cells = []
    for k,j,i in itertools.product(range(3),range(10),range(16)):
        n = k*187+j*17+i
        for a,b,c in itertools.permutations((1,187,17)):
            cells.append([n,n+a,n+a+b,n+a+b+c])
    cells = np.array(cells)
    negative = ratios(np,rest,cells)<0
    cells[negative] = cells[negative][:,[0,2,1,3]]
    return rest,cells


def ratios(np, pos, cells):
    vertices = pos[cells]
    return np.linalg.det(vertices[:,1:]-vertices[:,:1])/.008**3


def main():
    output = os.fdopen(os.dup(1),"w",encoding="ascii",buffering=1)
    os.dup2(2,1)
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from trace import load_bindings
    root = Path(sys.argv[1]).resolve(strict=True)
    info, handles = load_bindings(root)
    import Sofa, SofaRuntime, Sofa.Simulation
    import numpy as np
    for plugin in PLUGINS:
        SofaRuntime.importPlugin(plugin)
    rest,cells = topology(np)
    scene = Sofa.Core.Node("FEMPad")
    scene.gravity = [0,0,0]
    scene.dt = .001
    scene.addObject("DefaultAnimationLoop")
    scene.addObject("EulerExplicitSolver",symplectic=True)
    scene.addObject("TetrahedronSetTopologyContainer",position=rest.tolist(),tetrahedra=cells.tolist())
    nodes = scene.addObject("MechanicalObject",template="Vec3d",position=rest.tolist())
    mass = .246/len(rest)
    scene.addObject("UniformMass",totalMass=.246)
    scene.addObject("FixedProjectiveConstraint",indices=list(range(187)))
    scene.addObject("TetrahedronFEMForceField",method="large",youngModulus=1800.,poissonRatio=.32)
    load = scene.addObject("ConstantForceField",indices=list(range(748)),forces=np.zeros_like(rest).tolist())
    Sofa.Simulation.init(scene)
    try:
        info["requested_plugins"] = info["requested_plugins"]+PLUGINS
        info.update(nodes=len(rest),tetrahedra=len(cells),young_pa=1800,poisson=.32,mass_kg=.246)
        if os.name=="nt":
            import inventory
            info["loaded_modules"]=inventory.modules(root)
        Path("mechanics.json").write_text(json.dumps(info,indent=2))
        print("READY 4 SOFA 1000000",file=output)
        previous = np.array([[-36.,12.,-21.],[36.,12.,-21.]])*.001
        seq=1
        while True:
            line=sys.stdin.readline(256)
            if line=="STOP\n":
                break
            parts=line.split()
            if not line.endswith("\n") or len(parts)!=9 or parts[:3]!=["ADVANCE",str(seq),"20"]:
                raise ValueError("Invalid FEM command")
            target=np.array(parts[3:],dtype=float).reshape(2,3)*.001
            if not (np.all(target>=[-.056,-.006,-.032]) and np.all(target<=[.056,.036,.032])):
                raise ValueError("Tool outside pad")
            # Smooth normal penalty with velocity damping. The contact patch
            # follows each tool over the deformed surface at every substep.
            for step in range(1,21):
                tips=previous+(target-previous)*(step/20)
                surface=nodes.position.value[561:]
                velocity=nodes.velocity.value
                forces=velocity*(-mass*48)
                dx=surface[:,0]-tips[:,0,None]
                dz=surface[:,2]-tips[:,2,None]
                gap=surface[:,1]-tips[:,1,None]-(dx*dx+dz*dz)/.028
                normal=np.maximum(0,46*gap+.024*((target-previous)[:,1,None]*-50+velocity[561:,1]))
                normal[gap<=0]=0
                forces[561:,1]-=normal.sum(axis=0)
                # Smooth Coulomb friction, bounded by 0.22 times normal load.
                relative=(target-previous)[:,None,:]*50-velocity[None,561:,:]
                relative[:,:,1]=0
                speed=np.sqrt((relative**2).sum(axis=2)+.004**2)
                forces[561:]+=(relative*(.22*normal/speed)[:,:,None]).sum(axis=0)
                load.forces.value=forces
                Sofa.Simulation.animate(scene,.001)
            previous=target
            delta=nodes.position.value-rest
            jac=ratios(np,nodes.position.value,cells)
            if not (np.max(np.abs(delta))<.02 and jac.min()>.05 and jac.max()<4 and
                    np.max(np.abs(delta[:187]))<1e-10):
                raise RuntimeError("Invalid FEM geometry")
            packed=base64.b64encode(np.rint(delta*1e6).astype("<i2").tobytes()).decode()
            print("FEM",seq,round(scene.time.value*1e9),*normal.sum(axis=1),jac.min(),packed,file=output)
            seq+=2
    finally:
        Sofa.Simulation.unload(scene)


if __name__=="__main__":
    main()
