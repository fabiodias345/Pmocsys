import base64
import io
import unittest
from unittest.mock import patch

from PIL import Image, ImageDraw
import uel_agent as agent


class DetailCaptureTest(unittest.TestCase):
    def setUp(self):
        self.blank = Image.new('RGB', agent.WINDOW_SIZE, '#c0c0c0')
        self.loaded = self.blank.copy()
        draw = ImageDraw.Draw(self.loaded)
        for box in ((112, 210, 158, 225), (184, 210, 218, 225), (112, 368, 150, 383)):
            draw.rectangle(box, fill='black')
        self.clock = 0.0

    def sleep(self, seconds):
        self.clock += seconds

    def test_does_not_capture_while_detail_is_blank(self):
        frames = [self.blank, self.blank, self.loaded]
        def screenshot(**_kwargs):
            return frames.pop(0).copy() if len(frames) > 1 else frames[0].copy()
        with patch.object(agent.time, 'monotonic', lambda: self.clock), patch.object(agent.time, 'sleep', self.sleep), patch.object(agent, 'active_window'), patch.object(agent.pyautogui, 'screenshot', side_effect=screenshot), patch.object(agent.STOP, 'is_set', return_value=False):
            encoded = agent.detail_screenshot_data((0, 0, 1920, 1080), timeout=3)
        image = Image.open(io.BytesIO(base64.b64decode(encoded)))
        self.assertTrue(agent.detail_fields_visible(image))
        self.assertGreaterEqual(self.clock, 1.25)

    def test_blank_form_times_out_without_producing_an_image(self):
        with patch.object(agent.time, 'monotonic', lambda: self.clock), patch.object(agent.time, 'sleep', self.sleep), patch.object(agent, 'active_window'), patch.object(agent.pyautogui, 'screenshot', return_value=self.blank), patch.object(agent.STOP, 'is_set', return_value=False):
            with self.assertRaisesRegex(RuntimeError, 'Nenhuma imagem foi enviada'):
                agent.detail_screenshot_data((0, 0, 1920, 1080), timeout=2)

    def test_capture_honors_stop(self):
        with patch.object(agent.STOP, 'is_set', return_value=True):
            with self.assertRaisesRegex(RuntimeError, 'interrompida'):
                agent.detail_screenshot_data((0, 0, 1920, 1080))


if __name__ == '__main__':
    unittest.main()
