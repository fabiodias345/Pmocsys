import unittest
from unittest.mock import patch

import desktop


class DesktopTest(unittest.TestCase):
    def test_port_is_exclusive_even_against_legacy_http_server(self):
        with desktop.agent.AgentHTTPServer(('127.0.0.1', 0), desktop.agent.Handler) as first:
            with self.assertRaises(OSError):
                desktop.agent.ThreadingHTTPServer(first.server_address, desktop.agent.Handler)

    def test_refuses_port_already_used_by_legacy_server(self):
        with desktop.agent.ThreadingHTTPServer(('127.0.0.1', 0), desktop.agent.Handler) as first:
            with self.assertRaises(OSError):
                desktop.agent.AgentHTTPServer(first.server_address, desktop.agent.Handler)

    def test_only_fixed_start_uri_is_accepted(self):
        self.assertTrue(desktop.valid_arguments([]))
        self.assertTrue(desktop.valid_arguments(['pmocsys-robot://start']))
        self.assertTrue(desktop.valid_arguments(['pmocsys-robot://start/']))
        for arguments in (['https://example.com'], ['pmocsys-robot://start?exec=calc'], ['--run', 'calc']):
            self.assertFalse(desktop.valid_arguments(arguments))

    def test_second_instance_does_not_start_server(self):
        with patch.object(desktop, 'acquire_instance', return_value=None), patch.object(desktop, 'show_application') as show:
            desktop.main([])
        show.assert_not_called()

    def test_invalid_uri_never_starts_application(self):
        with patch.object(desktop, 'show_application') as show, patch.object(desktop, 'notify'):
            desktop.main(['pmocsys-robot://start?command=anything'])
        show.assert_not_called()


if __name__ == '__main__':
    unittest.main()
