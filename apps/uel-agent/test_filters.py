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

    def test_date_range_sets_both_dates_and_leaves_service_filter_empty(self):
        with ExitStack() as stack:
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
            handler = self.handler({'dateStart': '2026-11-01', 'dateEnd': '2026-11-05'})
            handler.do_POST()
            replace.assert_any_call((0, 0, 1020, 690), 120, 157, '')
            replace.assert_any_call((0, 0, 1020, 690), 184, 157, '2026')
            replace.assert_any_call((0, 0, 1020, 690), 130, 206, '01/11/2026')
            replace.assert_any_call((0, 0, 1020, 690), 235, 206, '05/11/2026')
            replace.assert_any_call((0, 0, 1020, 690), 180, 230, '')
            self.assertEqual(handler._json.call_args.args[0], 200)

    def test_invalid_or_cross_year_date_range_is_rejected_before_ui_actions(self):
        for payload in ({}, {'dateStart': '2026-11-05', 'dateEnd': '2026-11-01'},
                        {'dateStart': '2026-11-01', 'dateEnd': '2027-01-01'},
                        {'dateStart': 'not-a-date', 'dateEnd': '2026-11-05'}):
            with self.subTest(payload=payload), patch.object(agent, 'activate_window') as activate:
                handler = self.handler(payload)
                handler.do_POST()
                handler._json.assert_called_once_with(400, {'error': 'invalid_request_filter'})
                activate.assert_not_called()


if __name__ == '__main__':
    unittest.main()
