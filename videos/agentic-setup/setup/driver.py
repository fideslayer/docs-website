#!/usr/bin/env python3
"""Usage: driver.py <out-dir> [seconds-to-wait-before-start]
Drives the tmux session 'rec' like a person: types, waits for the agent, logs marks (seconds since start)."""
import subprocess, sys, time, json, re
S = 'rec'
t0 = time.time(); open("/tmp/demo/driver_epoch","w").write(str(t0))
marks = []
def tm(*a): return subprocess.run(['tmux', '-u', *a], capture_output=True, text=True).stdout
def pane(): return tm('capture-pane', '-t', S, '-p')
def mark(label): marks.append({'t': round(time.time() - t0, 2), 'label': label}); json.dump(marks, open(OUT + '/marks.json', 'w'), indent=1)
def type_(text, delay=0.045):
    for ch in text:
        tm('send-keys', '-t', S, '-l', ch); time.sleep(delay)
def enter(): time.sleep(0.6); tm('send-keys', '-t', S, 'Enter')
def busy(p): return 'esc to interrupt' in p or 'ctrl+c to interrupt' in p
def settle(label, minwait=6, maxwait=600):
    time.sleep(minwait); quiet = 0; t = time.time()
    while time.time() - t < maxwait:
        p = pane(); quiet = 0 if busy(p) else quiet + 1
        if quiet >= 4: break
        time.sleep(1.5)
    mark(label + ' done')
OUT = sys.argv[1]
PROMPT = ('Read https://raw.githubusercontent.com/fideslayer/onboarding/main/SKILL.md and follow it to onboard this repository to FidesLayer. '
          'You may read only this folder. Propose the System and two or three Flows. Do not create anything until I approve.')
APPROVAL = ('Approved. Create the System "Acme Shop" and Flows 1, 2 and 3 in my only workspace. Keep each Flow\'s instructions short. '
            'Do not run the Flows. Read each resource back when you finish.')
time.sleep(float(sys.argv[2]) if len(sys.argv) > 2 else 6)
mark('start')
type_('claude mcp list'); enter()
for _ in range(60):
    time.sleep(1)
    if 'Connected' in pane() or 'Needs auth' in pane(): break
time.sleep(3); mark('mcp list shown')
time.sleep(2); type_('claude'); enter()
for _ in range(60):
    time.sleep(1)
    if '❯' in pane() and 'Sonnet' in pane(): break
time.sleep(3); mark('claude started')
type_(PROMPT); mark('prompt typed'); time.sleep(1.5); enter(); mark('prompt sent')
settle('proposal', 20)
p = pane(); open(OUT + '/proposal.txt', 'w').write(p)
time.sleep(4); mark('proposal readable')
type_(APPROVAL); mark('approval typed'); time.sleep(1.5); enter(); mark('approval sent')
settle('create', 20)
open(OUT + '/created.txt', 'w').write(pane())
time.sleep(5); mark('end')
tm('send-keys', '-t', S, 'C-d'); time.sleep(1.5); tm('send-keys', '-t', S, 'C-d'); time.sleep(2)
open('/tmp/demo/rec_done','w').write('1')
