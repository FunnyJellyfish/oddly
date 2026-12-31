# The released tiny-voca voice as the starting point of a new training run. python start.py tiny-voca.pt start.pt
import sys, torch
s = torch.load(sys.argv[1], map_location='cpu', weights_only=True); print({k: (v if not isinstance(v, dict) else len(v)) for k, v in s.items()})
torch.save({'format_version': s['format_version'], 'config': s['config'], 'frontend': s['frontend']['fingerprint'], 'annotation': s['annotation'], 'step': 0, 'datasets': [], 'recipe': {'gan_start': 10**9},
            'system': {'model.' + k: v for k, v in s['model'].items()}}, sys.argv[2])
