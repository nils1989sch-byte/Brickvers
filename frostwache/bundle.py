"""Pack the Pinebrook entry point for offline play using Python's standard library."""
from base64 import b64encode
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
GAME = ROOT / "game"
HTML = ROOT / "Frostwache.html"
ARCHIVE = GAME / "Frostwache.zip"
LICENSES = (GAME / "world/THREE-LICENSE.txt", GAME / "assets/OFL.txt", GAME / "assets/textures/LICENSE.txt")
MIME = {".ttf": "font/ttf", ".woff": "font/woff", ".woff2": "font/woff2",
        ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
        ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4"}


def asset(base, path):
    file = (base / path.split("?")[0]).resolve()
    file.relative_to(GAME)
    return file


def stylesheet(match):
    css = asset(GAME, match[1])

    def embed_url(url):
        path = url[1].strip().strip("\"'")
        if path.startswith(("data:", "#")):
            return url[0]
        file = asset(css.parent, path)
        encoded = b64encode(file.read_bytes()).decode("ascii")
        return f'url("data:{MIME[file.suffix.lower()]};base64,{encoded}")'

    source = re.sub(r"url\(([^)]*)\)", embed_url, css.read_text("utf-8"))
    return f"<style>\n{source}\n</style>"


def inline_texture(match):
    """Detail textures referenced as quoted paths in scripts (materials.js)."""
    file = asset(GAME, match[2])
    encoded = b64encode(file.read_bytes()).decode("ascii")
    return f'{match[1]}data:{MIME[file.suffix.lower()]};base64,{encoded}{match[1]}'


def script(match):
    source = asset(GAME, match[1]).read_text("utf-8")
    source = re.sub(r"(['\"])(assets/textures/[\w.-]+\.(?:jpg|jpeg|png|webp))\1", inline_texture, source)
    # The optional previous edition is served separately on the website.
    source = source.replace('<a href="kreuzung.html">Zur klassischen Version</a>',
                            '<a href="">Erneut versuchen</a>')
    source = re.sub(r"</script", r"<\\/script", source, flags=re.I)
    return f"<script>\n{source}\n</script>"


def notice_id(file):
    # Generic names (LICENSE.txt) take their folder name, e.g. textures-LICENSE.
    return f"{file.parent.name}-{file.stem}" if file.stem == "LICENSE" else file.stem


def build():
    source = (GAME / "pinebrook.html").read_text("utf-8")
    source, styles = re.subn(r'<link rel="stylesheet" href="([^"]+)">', stylesheet, source)
    source, scripts = re.subn(r'<script src="([^"]+)"></script>', script, source)
    # The title film: title.js turns the text back into a file (Blob).
    source = re.sub(r'data-src="(assets/[\w.-]+)"', lambda m: 'data-src="' + f'data:{MIME[Path(m[1]).suffix]};base64,'
                    + b64encode(asset(GAME, m[1]).read_bytes()).decode("ascii") + '"', source)
    if not styles or not scripts or re.search(r'<script\s+src=|<link rel="stylesheet"', source):
        raise ValueError("Unvollständige Einbettung der Skripte oder Stylesheets")
    notices = "\n".join(f'<script type="text/plain" id="{notice_id(f)}">\n{f.read_text("utf-8")}\n</script>'
                        for f in LICENSES)
    source = source.replace("</body>", notices + "\n</body>")
    HTML.write_bytes(source.encode("utf-8"))
    files = [HTML, ROOT / "Liesmich.txt", *LICENSES]
    tech = ROOT / "Technik.md"
    if tech.is_file():
        files.append(tech)
    with ZipFile(ARCHIVE, "w", compression=ZIP_DEFLATED, compresslevel=8) as archive:
        for file in files:
            archive.write(file, f"{notice_id(file)}{file.suffix}" if file.stem == "LICENSE" else file.name)
    with ZipFile(ARCHIVE) as archive:
        if archive.testzip() or archive.read(HTML.name) != HTML.read_bytes():
            raise ValueError("Fehler beim Prüfen des ZIP-Archivs")
    print(f"{scripts} Skripte und {styles} Stylesheets eingebettet.")
    print(f"{ARCHIVE.name} enthält " + ", ".join(f.name for f in files))


if __name__ == "__main__":
    build()
