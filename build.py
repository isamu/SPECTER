from pathlib import Path

page = Path("index.html").read_text()
page = page.replace('<link rel="stylesheet" href="style.css">',
                    '<style>' + Path("style.css").read_text() + '</style>')
for script in ('sample.js', 'audio.js', 'ocular.js', 'optics.js', 'mesh.js', 'cockpit.js', 'ui.js'):
    page = page.replace(f'<script src="{script}"></script>',
                        '<script>' + Path(script).read_text() + '</script>')
Path("SPECTER.html").write_text(page + '\n<!--\n' + Path("LICENSE").read_text() + '-->\n')
