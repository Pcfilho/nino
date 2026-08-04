#!/usr/bin/env python3
"""Cerca mecanica: todo tamanho de TEXTO citado em spec de design tem que estar na escala
fechada do Nino (28/22/17/15/12).

Por que existe: duas vezes eu escrevi tamanho fora da escala numa tabela normativa (o "13" da
spec-06, emendado no #268; o "16 semibold + 13" da anatomia da carteira, emendado no #312).
Redigindo tabela a cabeca esta no ritmo do texto, nao no sistema — e o build sai MAIS conforme
que a spec, que e o pior lugar pra descobrir o erro.

Cobertura ESTREITA de proposito (mesma doutrina do grep de travessao da voz): so pega numero em
contexto tipografico declarado. Nao tenta adivinhar se "46pt" e fonte ou tile — nao e, e um
detector esperto demais vira ruido e a gente desliga.

Uso:  python3 docs/design/tools/spec-type-scale.py docs/design/**/*.md
      (sem argumento, varre docs/design/ inteiro)
Saida: linha por violacao. Exit 1 se houver alguma.
"""
import glob
import os
import re
import sys

ESCALA = {28, 22, 17, 15, 12}

# So numero de DOIS digitos, e so em contexto tipografico DECLARADO e adjacente. Cobertura
# estreita de proposito: "46pt" de tile e "19/07" de data nao sao fonte, e um detector que tenta
# adivinhar produz ruido, ruido produz desligamento, e ai a cerca nao existe mais.
TIPOGRAFIA = r'texto|fonte|t[íi]tulo|subt[íi]tulo|corpo|caption|label|Nunito|Quicksand'
PAR_TAMANHO_LEADING = re.compile(r'\b(\d{2})\s*/\s*\d{2}\b')          # 15/21 -> checa so o 1o
PESO = re.compile(r'\b(\d{2})\s+(?:semibold|bold|medium|regular)\b', re.I)
DIRETO = re.compile(r'(?:' + TIPOGRAFIA + r')\s+(\d{2})\b(?!\s*(?:pt|px|%|ms))', re.I)

# Linhas que discutem a escala (inclusive documentando uma correcao) nao sao violacao.
ISENTAS = re.compile(r'escala\s+(?:fechada|real|do Nino)|28/22/17/15/12|fora da escala|'
                     r'n[aã]o existe[m]? na escala|corre[çc][aã]o|emendad|pedia', re.I)


def varrer(path):
    achados = []
    with open(path, encoding='utf-8') as f:
        for n, linha in enumerate(f, 1):
            if ISENTAS.search(linha):
                continue
            vistos = set()
            padroes = [PESO, DIRETO]
            if re.search(TIPOGRAFIA, linha, re.I):
                padroes.append(PAR_TAMANHO_LEADING)
            for p in padroes:
                for m in p.finditer(linha):
                    v = int(m.group(1))
                    if v in vistos or v in ESCALA:
                        continue
                    vistos.add(v)
                    achados.append((n, v, linha.strip()[:110]))
    return achados


def main():
    alvos = sys.argv[1:]
    if not alvos:
        base = os.path.join(os.path.dirname(__file__), '..')
        alvos = glob.glob(os.path.join(base, '**', '*.md'), recursive=True)
    total = 0
    for path in sorted(set(alvos)):
        for n, v, linha in varrer(path):
            total += 1
            rel = os.path.relpath(path)
            print(f'{rel}:{n}: tamanho {v} fora da escala 28/22/17/15/12')
            print(f'    {linha}')
    if total:
        print(f'\n{total} violacao(oes). Escala fechada: 28/22/17/15/12 '
              f'(direction-pack-v1.md §1, "tipografia pela regra do peso").')
        return 1
    print('escala tipografica ok')
    return 0


if __name__ == '__main__':
    sys.exit(main())
