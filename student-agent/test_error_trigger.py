#!/usr/bin/env python3
"""
Test Error Trigger Script for LabMonitor Student Agent
-------------------------------------------------------
Demonstrates automatic Python uncaught exception capture and sending to the
teacher Spring Boot server.

Usage:
    python test_error_trigger.py [syntax|name|index] [--server http://192.168.x.x:8080] [--pc-id PC-01]
"""

import sys
import argparse
from agent import StudentAgent, load_config

def trigger_syntax_error(agent: StudentAgent):
    print("Simulating SyntaxError on PC-01...")
    agent.report_error(
        error_type="SyntaxError",
        message="invalid syntax",
        file_name="test_syntax_demo.py",
        line_num=42,
        code_excerpt="if node.left = None:",
        severity="CRITICAL",
        traceback_lines=[
            "Traceback (most recent call last):",
            '  File "test_syntax_demo.py", line 42',
            "    if node.left = None:",
            "    ^",
            "SyntaxError: invalid syntax"
        ]
    )

def trigger_name_error(agent: StudentAgent):
    print("Simulating NameError on PC-01...")
    agent.report_error(
        error_type="NameError",
        message="name 'total' is not defined",
        file_name="accumulator.py",
        line_num=18,
        code_excerpt="return total + current_val",
        severity="HIGH",
        traceback_lines=[
            "Traceback (most recent call last):",
            '  File "/home/student/lab2/accumulator.py", line 18',
            "    return total + current_val",
            "    ^",
            "NameError: name 'total' is not defined"
        ]
    )

def trigger_index_error(agent: StudentAgent):
    print("Simulating IndexError on PC-01...")
    agent.report_error(
        error_type="IndexError",
        message="list index out of range",
        file_name="linked_queue.py",
        line_num=87,
        code_excerpt="head_elem = self._elements[len(self._elements)]",
        severity="MEDIUM",
        traceback_lines=[
            "Traceback (most recent call last):",
            '  File "/home/student/lab2/linked_queue.py", line 87',
            "    head_elem = self._elements[len(self._elements)]",
            "    ^",
            "IndexError: list index out of range"
        ]
    )

def main():
    default_server, default_pc, _, default_bay, _ = load_config()

    parser = argparse.ArgumentParser(description="Trigger test errors for LabMonitor agent")
    parser.add_argument("type", choices=["syntax", "name", "index"], nargs="?", default="syntax", help="Error type to simulate")
    parser.add_argument("--server", type=str, default=default_server, help="Teacher Server URL")
    parser.add_argument("--pc-id", type=str, default=default_pc, help="Workstation ID")

    args = parser.parse_args()

    agent = StudentAgent(server_url=args.server, workstation_id=args.pc_id, bay=default_bay)

    if args.type == "syntax":
        trigger_syntax_error(agent)
    elif args.type == "name":
        trigger_name_error(agent)
    elif args.type == "index":
        trigger_index_error(agent)

if __name__ == "__main__":
    main()
