# tiny-voca's own annotation step. The listener expects American sounds: a French "zis" is looked for as a z, not as a th
from tiny_voca import annotate
from tiny_voca.align import PhoneRecognizer
label = PhoneRecognizer.label
PhoneRecognizer.label = lambda self, s: label(self, {'ð': 'z'}.get(s, s))
annotate.main()
