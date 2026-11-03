import io
from pathlib import Path
import tempfile
import unittest
import zipfile

import installer


class InstallerTest(unittest.TestCase):
    def package(self, files):
        data = io.BytesIO()
        with zipfile.ZipFile(data, 'w') as archive:
            for name, content in files.items():
                archive.writestr(name, content)
        data.seek(0)
        return zipfile.ZipFile(data)

    def test_installs_bundled_files_and_preserves_unrelated_files(self):
        with tempfile.TemporaryDirectory() as folder, self.package({'PMOCSYS-Robo.exe': b'exe', '_internal/python313.dll': b'dll'}) as archive:
            root = Path(folder)
            (root / 'personal.txt').write_text('keep')
            installer.extract_package(archive, root)
            self.assertEqual((root / 'PMOCSYS-Robo.exe').read_bytes(), b'exe')
            self.assertEqual((root / 'personal.txt').read_text(), 'keep')
            # Reinstallation skips identical files, including a running executable.
            installer.extract_package(archive, root)

    def test_rejects_all_paths_before_writing_any_file(self):
        for name in ('../escape.exe', '/absolute.exe', 'C:/escape.exe', 'folder/../../escape', 'file:stream'):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as folder, self.package({'PMOCSYS-Robo.exe': b'exe', name: b'bad'}) as archive:
                with self.assertRaises(ValueError):
                    installer.extract_package(archive, Path(folder))
                self.assertEqual(list(Path(folder).iterdir()), [])

    def test_refuses_incomplete_package(self):
        with tempfile.TemporaryDirectory() as folder, self.package({'readme.txt': b'no executable'}) as archive:
            with self.assertRaises(ValueError):
                installer.extract_package(archive, Path(folder))


if __name__ == '__main__':
    unittest.main()
