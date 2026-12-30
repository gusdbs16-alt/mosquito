"""tmp/play의 그림을 네 장씩 묶는다. 실행: conda run -n cli python scripts/sheet.py"""
from pathlib import Path
from PIL import Image
d = Path(__file__).resolve().parent.parent / 'tmp/play'
f = sorted(d.glob('[0-9]*.png'))
for k in range(0, len(f), 4):
    s = Image.new('RGB', (1920, 1080))
    for i, n in enumerate(f[k:k + 4]):
        s.paste(Image.open(n).convert('RGB').resize((960, 540)), ((i % 2) * 960, (i // 2) * 540))
    s.save(d / f'sheet{k // 4}.png')
