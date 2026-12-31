# the features moved to another computer: tell tiny-voca where they are now
import json, os
p = 'ann/annotations.json'; d = json.load(open(p)); d['acoustic_root'] = os.path.abspath('feat'); json.dump(d, open(p, 'w'))
