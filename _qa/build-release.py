"""Copy the reviewed production allowlist into a new directory."""
import argparse
from pathlib import Path, PurePosixPath
import shutil

ROOT = Path(__file__).resolve().parents[1]


def build(destination):
    names = (ROOT / 'publish-files.txt').read_text(encoding='utf-8').splitlines()
    if not names or len({name.casefold() for name in names}) != len(names):
        raise ValueError('Publishing allowlist must be nonempty and unique')
    sources = []
    for name in names:
        path = PurePosixPath(name)
        if not path.parts or path.is_absolute() or '\\' in name or ':' in name or path.as_posix() != name:
            raise ValueError(f'Invalid allowlist path: {name}')
        if any(part.startswith(('.', '_')) for part in path.parts):
            raise ValueError(f'Hidden or maintenance path: {name}')
        source = ROOT
        for part in path.parts:
            source = source / part
            if source.is_symlink() or source.is_junction():
                raise ValueError(f'Linked path: {name}')
        if not source.is_file():
            raise ValueError(f'Missing production file: {name}')
        sources.append((name, source))
    if (ROOT / 'CNAME').read_text().strip() != 'jacknoble.org' or 'CNAME' not in names:
        raise ValueError('Expected jacknoble.org in the publishing artifact')
    destination.mkdir(parents=True, exist_ok=False)
    for name, source in sources:
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    print(f'Prepared {len(sources)} production files in {destination}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New directory for the Pages artifact')
    build(parser.parse_args().output)
