"""Read only the three bounded diagnostic members; never extract archive paths."""
import json
import pathlib
import stat
import sys
import zipfile


def read_artifact(archive, output):
    archive = pathlib.Path(archive)
    if archive.stat().st_size > 32 * 1024 * 1024:
        raise ValueError("Scraper artifact exceeds 32 MiB")
    required = {"run-state.json", "pipeline-scraper-summary.json", "repair-manifest.json"}
    with zipfile.ZipFile(archive) as bundle:
        entries = bundle.infolist()
        if len(entries) > 100:
            raise ValueError("Too many artifact members")
        names = [entry.filename for entry in entries]
        if len(names) != len(set(names)):
            raise ValueError("Duplicate artifact members")
        records = {}
        for entry in entries:
            name = entry.filename
            if name.startswith(("/", "\\")) or "\\" in name or ".." in name.split("/"):
                raise ValueError("Unsafe artifact path")
            if stat.S_ISLNK(entry.external_attr >> 16) or entry.flag_bits & 1:
                raise ValueError("Unsupported artifact member")
            if name not in required:
                continue
            limit = 16384 if name == "repair-manifest.json" else 16 * 1024 * 1024
            if entry.file_size > limit:
                raise ValueError("Diagnostic member exceeds size limit")
            with bundle.open(entry) as stream:
                content = stream.read(limit + 1)
            if len(content) > limit:
                raise ValueError("Diagnostic expansion exceeds size limit")
            json.loads(content)
            records[name] = content
        if set(records) != required:
            raise ValueError("Missing scraper repair diagnostics; run the updated scraper first")
    target = pathlib.Path(output)
    target.mkdir(parents=True, exist_ok=True)
    for name, content in records.items():
        destination = target / name
        with destination.open("xb") as stream:
            stream.write(content)


if __name__ == "__main__":
    try:
        read_artifact(sys.argv[1], sys.argv[2])
    except (ValueError, OSError, zipfile.BadZipFile, KeyError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
