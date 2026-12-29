"""Build an unsigned, distinct Wine-only rehearsal MSI with wixl 0.106."""
import argparse
from hashlib import sha256
from pathlib import Path
import subprocess
import tempfile
import uuid
from xml.etree.ElementTree import Element, SubElement, ElementTree

NS = uuid.UUID("eaa99e55-b333-44c4-92af-d324af2dd5f7")


def build(kit, output):
    kit = kit.resolve()
    output = output.resolve()
    if output.exists() or output.is_relative_to(kit):
        raise ValueError("Choose a new MSI outside the kit")
    expected = {}
    for line in (kit/"SHA256SUMS").read_text().splitlines():
        digest, name = line.split("  ", 1)
        expected[name] = digest
    actual = {}
    for file in kit.rglob("*"):
        if file.is_symlink():
            raise ValueError("Linked entry")
        if file.is_file() and file != kit/"SHA256SUMS":
            actual[file.relative_to(kit).as_posix()] = sha256(file.read_bytes()).hexdigest()
    if actual != expected or not {"OmegaDiagnostics.exe", "workers/physiology/runtime.json"} <= actual.keys():
        raise ValueError("Expected a complete dual-engine kit")
    wix = Element("Wix", xmlns="http://schemas.microsoft.com/wix/2006/wi")
    product = SubElement(wix, "Product", Id="*", Name="Omega Diagnostics Lab", Language="1033",
                         Version="5.2.0", Manufacturer="Omega", UpgradeCode=str(NS))
    SubElement(product, "Package", InstallerVersion="500", Compressed="yes", InstallScope="perMachine")
    SubElement(product, "Media", Id="1", Cabinet="kit.cab", EmbedCab="yes")
    root = SubElement(product, "Directory", Id="TARGETDIR", Name="SourceDir")
    program = SubElement(root, "Directory", Id="ProgramFiles64Folder")
    dirs = {Path("."): SubElement(program, "Directory", Id="INSTALLDIR", Name="Omega Diagnostics Lab")}
    feature = SubElement(product, "Feature", Id="Diagnostics", Level="1", Title="Diagnostics")
    for n, name in enumerate(sorted(actual)):
        file = Path(name)
        for path in reversed(file.parents):
            if path not in dirs:
                dirs[path] = SubElement(dirs[path.parent], "Directory", Id=f"D{len(dirs)}", Name=path.name)
        key = f"C{n}"
        component = SubElement(dirs[file.parent], "Component", Id=key, Win64="yes", Guid=str(uuid.uuid5(NS, name)))
        SubElement(component, "File", Id=f"F{n}", Source=name, KeyPath="yes")
        SubElement(feature, "ComponentRef", Id=key)
    with tempfile.TemporaryDirectory(dir=kit.parent) as tmp:
        source = Path(tmp)/"lab.wxs"
        ElementTree(wix).write(source, encoding="utf-8", xml_declaration=True)
        subprocess.run(["wixl", "-a", "x64", "-o", output, source], cwd=kit, check=True)
    print(f"Unsigned lab MSI with {len(actual)} files", sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("kit", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.kit, args.output)
