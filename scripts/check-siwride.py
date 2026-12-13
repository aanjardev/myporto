"""Run: python3 scripts/check-siwride.py"""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
for name in ['portfolio.initial.json', 'portfolio.json']:
    path = root / 'data' / name
    if not path.exists():
        continue
    tables = json.loads(path.read_text())['tables']
    projects = sorted(tables['project'], key=lambda row: row['order'])
    matches = [row for row in projects if row['slug'] == 'siwride']
    assert len(matches) == 1, name
    project = matches[0]
    assert projects[1] == project and projects[0]['slug'] == 'dinoyo-kamera-erp-system'
    assert [row['order'] for row in projects] == list(range(len(projects)))
    assert project['isVisible'] and project['liveUrl'] == 'https://siwride.com'
    assert project['githubUrl'] == 'https://github.com/fekusatech/siwride'
    assert (root / 'public' / project['image'].lstrip('/')).is_file()
    for table in ['projectTech', 'projectFeature', 'projectResponsibility', 'projectHighlight']:
        assert any(row['projectId'] == project['id'] for row in tables[table]), table
    print(f'{name}: SIWRIDE links, cover, relations, and order OK')

    for slug, folder, count in [('numora', 14, 11), ('siwride', 15, 8)]:
        project = next(row for row in projects if row['slug'] == slug)
        expected = [f'/images/projects/{folder}/{n}.png' for n in range(1, count + 1)]
        screenshots = sorted((row for row in tables['projectScreenshot'] if row['projectId'] == project['id']), key=lambda row: row['order'])
        assert project['image'] == expected[0], (name, slug, 'cover')
        assert [row['src'] for row in screenshots] == expected, (name, slug, 'gallery order')
        assert all((root / 'public' / src.lstrip('/')).is_file() for src in expected)
        print(f'{name}: {slug} cover and {count} screenshots OK')
