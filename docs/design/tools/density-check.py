#!/usr/bin/env python3
"""Régua de densidade das telas do Nino — "muito espaço vazio" vira número.

Mede um screenshot e devolve as quatro métricas do adendo mascote-guia §6:

  D1  ocupação vertical   % das linhas úteis que contêm conteúdo         >= 25%
  D2  maior vão interno   maior faixa contínua vazia entre o 1º e o
                          último conteúdo, em % da altura                <= 12%
  D3  cauda morta         vazio abaixo do último conteúdo, em % da alt.  <= 18%
  D4  topo morto          vazio acima do primeiro conteúdo, em % da alt. <= 12%

Uso:
    python3 docs/design/tools/density-check.py shot.png [outro.png ...]

Saída: uma tabela por arquivo + PASS/FAIL por métrica; exit code 1 se qualquer
tela reprovar (dá para pendurar num CI de QA visual quando quisermos).

Sem dependência: usa `sips` (macOS) para converter em BMP e lê os bytes na mão —
o mesmo caminho já usado nas medições de cor do #266, porque não temos PIL nos
worktrees.

Por que quatro métricas e não uma: a tela de confirmação de foto (#294) tinha 46%
de ocupação — número saudável — e ainda assim lia como vazia, porque um terço
dela era um buraco contínuo no meio. Ocupação total não captura buraco.
"""

import os
import struct
import subprocess
import sys
from collections import Counter

# Limites do adendo §6. Calibrados contra as 4 telas reprovadas nos gates de
# 2026-07-22; ver a nota de honestidade lá (D3 é o mais frágil, passa o tcharam
# por 1.1 ponto percentual).
LIMITS = {
    "D1_ocupacao_min": 25.0,
    "D2_vao_interno_max": 12.0,
    "D3_cauda_max": 18.0,
    "D4_topo_max": 12.0,
}

TOP_IGNORE = 0.06  # status bar
BOTTOM_IGNORE = 0.02  # home indicator
DIFF_THRESHOLD = 26  # soma |ΔR|+|ΔG|+|ΔB| para o pixel contar como conteúdo
ROW_INK_MIN = 0.012  # >1.2% da largura com tinta = a linha tem conteúdo


def load_pixels(png_path):
    """Devolve (matriz RGB, largura, altura). Converte via sips, lê BMP cru."""
    bmp_path = png_path + ".density.bmp"
    subprocess.run(
        ["sips", "-s", "format", "bmp", png_path, "--out", bmp_path],
        capture_output=True,
        check=True,
    )
    try:
        data = open(bmp_path, "rb").read()
    finally:
        os.path.exists(bmp_path) and os.remove(bmp_path)

    offset = struct.unpack("<I", data[10:14])[0]
    width = struct.unpack("<i", data[18:22])[0]
    height_raw = struct.unpack("<i", data[22:26])[0]
    bpp = struct.unpack("<H", data[28:30])[0]
    bottom_up = height_raw > 0
    height = abs(height_raw)
    stride = ((width * bpp // 8) + 3) // 4 * 4
    step = bpp // 8

    rows = []
    for y in range(height):
        src = height - 1 - y if bottom_up else y
        base = offset + src * stride
        rows.append(
            [
                (data[base + x * step + 2], data[base + x * step + 1], data[base + x * step])
                for x in range(width)
            ]
        )
    return rows, width, height


def row_background(row, width):
    """Cor de fundo da linha = moda das margens laterais (4% de cada lado).

    Por linha, e não global, porque o fundo do Nino é gradiente vertical quente
    (Aconchego v2 §3.1): um fundo global marcaria o gradiente inteiro como tinta.
    """
    edge = [row[x] for x in range(int(width * 0.04))]
    edge += [row[x] for x in range(int(width * 0.96), width)]
    return Counter(edge).most_common(1)[0][0]


def measure(png_path):
    rows, width, height = load_pixels(png_path)
    y_start, y_end = int(height * TOP_IGNORE), int(height * (1 - BOTTOM_IGNORE))
    useful = y_end - y_start

    occupied = []
    for y in range(y_start, y_end):
        row = rows[y]
        bg = row_background(row, width)
        ink = sum(
            1
            for (r, g, b) in row
            if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > DIFF_THRESHOLD
        )
        if ink / width > ROW_INK_MIN:
            occupied.append(y)

    if not occupied:
        return {"D1": 0.0, "D2": 0.0, "D3": 100.0, "D4": 100.0, "empty": True}

    first, last = occupied[0], occupied[-1]
    occ = set(occupied)
    gaps, run = [], 0
    for y in range(first, last + 1):
        if y in occ:
            if run:
                gaps.append(run)
            run = 0
        else:
            run += 1
    if run:
        gaps.append(run)

    return {
        "D1": len(occupied) / useful * 100,
        "D2": (max(gaps) if gaps else 0) / height * 100,
        "D3": (y_end - last) / height * 100,
        "D4": (first - y_start) / height * 100,
        "empty": False,
    }


def report(png_path):
    m = measure(png_path)
    checks = [
        ("D1 ocupação vertical", m["D1"], ">=", LIMITS["D1_ocupacao_min"]),
        ("D2 maior vão interno", m["D2"], "<=", LIMITS["D2_vao_interno_max"]),
        ("D3 cauda morta", m["D3"], "<=", LIMITS["D3_cauda_max"]),
        ("D4 topo morto", m["D4"], "<=", LIMITS["D4_topo_max"]),
    ]
    print(f"\n{os.path.basename(png_path)}")
    ok = True
    for label, value, op, limit in checks:
        passed = value >= limit if op == ">=" else value <= limit
        ok = ok and passed
        print(f"  {'✅' if passed else '❌'} {label:24} {value:6.1f}%  (limite {op} {limit}%)")
    return ok


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    results = [report(p) for p in sys.argv[1:]]
    print()
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
