"""Makes the two guide PDFs from their HTML pages with Microsoft Edge (no extra packages)."""
import pathlib, subprocess, tempfile
HERE = pathlib.Path(__file__).resolve().parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
for page, name in (("guide.html", "AquaFlow-AutoCAD-Plugin-Guide.pdf"),
                   ("existing-drawing.html", "AquaFlow-AutoCAD-Existing-Drawing-Guide.pdf")):
    out = HERE / name
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        subprocess.run([EDGE, "--headless", "--disable-gpu", f"--user-data-dir={profile}", "--no-pdf-header-footer",
                        f"--print-to-pdf={out}", (HERE / page).as_uri()], check=True, timeout=120)
    print(out, out.stat().st_size)
