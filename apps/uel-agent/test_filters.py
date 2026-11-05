import io
import json
import unittest
from contextlib import ExitStack
from unittest.mock import Mock, patch

import uel_agent as agent


class SearchFilterTest(unittest.TestCase):
    def handler(self, payload):
        data = json.dumps(payload).encode()
        handler = agent.Handler.__new__(agent.Handler)
        handler.path = '/start'
        handler.headers = {'Content-Length': str(len(data))}
        handler.rfile = io.BytesIO(data)
        handler._authorized = Mock(return_value=True)
        handler._json = Mock()
        return handler

    def test_only_approved_service_filters_reach_the_ui(self):
        for term in ('REFRIGE', 'CONDICIONADO'):
            with self.subTest(term=term), ExitStack() as stack:
                stack.enter_context(patch.object(agent, 'activate_window', return_value=(0, 0, 1020, 690)))
                stack.enter_context(patch.object(agent, 'wait_window', return_value=(0, 0, 1020, 690)))
                stack.enter_context(patch.object(agent, 'click_at'))
                replace = stack.enter_context(patch.object(agent, 'replace_at'))
                stack.enter_context(patch.object(agent, 'wait_for_results'))
                stack.enter_context(patch.object(agent, 'screenshot_data', return_value='image'))
                stack.enter_context(patch.object(agent.time, 'sleep'))
                stack.enter_context(patch.object(agent.pyautogui, 'press'))
                stack.enter_context(patch.object(agent.pyautogui, 'doubleClick'))
                stack.enter_context(patch.object(agent.pyautogui, 'screenshot'))
                stack.enter_context(patch.object(agent.win32gui, 'GetForegroundWindow', return_value=1))
                stack.enter_context(patch.object(agent.win32gui, 'GetClassName', return_value='ComboBox'))
                stack.enter_context(patch.object(agent.win32gui, 'SendMessage', return_value=3))
                stack.enter_context(patch.object(agent.win32gui, 'EnumChildWindows', side_effect=lambda window, callback, extra: callback(2, extra)))
                handler = self.handler({'serviceFilter': term})
                handler.do_POST()
                replace.assert_any_call((0, 0, 1020, 690), 180, 230, term)
                self.assertEqual(handler._json.call_args.args[0], 200)

    def test_unapproved_or_empty_filter_is_rejected_before_ui_actions(self):
        for term in ('', 'AR CONDICIONADO', 'QUALQUER', None):
            with self.subTest(term=term), patch.object(agent, 'activate_window') as activate:
                handler = self.handler({'serviceFilter': term})
                handler.do_POST()
                handler._json.assert_called_once_with(400, {'error': 'invalid_request_filter'})
                activate.assert_not_called()


if __name__ == '__main__':
    unittest.main()
