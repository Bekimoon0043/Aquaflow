"""Makes AquaFlow-AutoCAD-Plugin-Guide.pdf from guide.html with Microsoft Edge (no extra packages)."""
import pathlib, subprocess, tempfile
HERE = pathlib.Path(__file__).resolve().parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
out = HERE / "AquaFlow-AutoCAD-Plugin-Guide.pdf"
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
    subprocess.run([EDGE, "--headless", "--disable-gpu", f"--user-data-dir={profile}", "--no-pdf-header-footer",
                    f"--print-to-pdf={out}", (HERE / "guide.html").as_uri()], check=True, timeout=120)
print(out, out.stat().st_size)
