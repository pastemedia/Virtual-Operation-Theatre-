"""Build a self-contained offline Omega Virtual OT 6.0 Operating Theatre HTML bundle."""
import hashlib
from pathlib import Path
import sys

THREE_SHA256 = "170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa"
ROOT = Path(__file__).resolve().parents[2]


def load_three() -> str:
    three_path = ROOT / "third_party/three/three.min.js"
    lic_path = ROOT / "third_party/three/LICENSE"
    if not three_path.exists():
        raise FileNotFoundError(f"Missing vendored Three.js at {three_path}")
    raw = three_path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != THREE_SHA256:
        raise ValueError(f"Three.js SHA-256 mismatch: {digest} != {THREE_SHA256}")
    header = f"/*\n{lic_path.read_text(encoding='utf-8').strip()}\n*/\n" if lic_path.exists() else ""
    return header + raw.decode("utf-8")


def build_bundle(output: Path) -> Path:
    theatre_dir = ROOT / "apps/theatre"
    html = (theatre_dir / "index.html").read_text(encoding="utf-8")
    css = (theatre_dir / "styles.css").read_text(encoding="utf-8")
    three = load_three()

    scripts = [
        theatre_dir / "core/registry.js",
        theatre_dir / "core/procedure_specs.js",
        theatre_dir / "core/osats.js",
        theatre_dir / "core/cholecystectomy.js",
        theatre_dir / "core/appendectomy.js",
        theatre_dir / "core/vascular.js",
        theatre_dir / "core/hernia.js",
        theatre_dir / "core/thoracostomy.js",
        theatre_dir / "core/gastrectomy.js",
        theatre_dir / "core/cricothyroidotomy.js",
        theatre_dir / "core/colectomy.js",
        theatre_dir / "core/craniotomy.js",
        theatre_dir / "core/cesarean.js",
        theatre_dir / "core/orthopedics.js",
        theatre_dir / "core/cabg.js",
        theatre_dir / "core/replay.js",
        theatre_dir / "core/curriculum.js",
        theatre_dir / "core/coach.js",
        theatre_dir / "core/mechanics80.js",
        theatre_dir / "core/pbr_materials.js",
        theatre_dir / "core/deformable.js",
        theatre_dir / "core/dicom_volume.js",
        theatre_dir / "core/medical_import.js",
        theatre_dir / "core/volume_mesh3d.js",
        theatre_dir / "core/xr_haptics.js",
        theatre_dir / "core/exam.js",
        theatre_dir / "core/audio.js",
        theatre_dir / "core/ct_slices.js",
        theatre_dir / "core/body3d.js",
        theatre_dir / "scene.js",
        theatre_dir / "app.js",
    ]
    bundled_js = "\n;\n".join(
        f"// === {p.relative_to(ROOT).as_posix()} ===\n" + p.read_text(encoding="utf-8")
        for p in scripts
    )

    def safe_script(code: str) -> str:
        return code.replace("</script>", "<\\/script>")

    html = html.replace("/*STYLES*/", css)
    html = html.replace("/*THREE*/", safe_script(three))
    html = html.replace("/*APP*/", safe_script(bundled_js))
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html, encoding="utf-8")
    return output


def main() -> int:
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "out/theatre/omega-theatre.html"
    built = build_bundle(target)
    print(f"Built self-contained Omega Virtual OT 9.5.0 bundle: {built} ({built.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
