def premix_graph(n):
    graph = []
    graph += [
        ''.join(f'[v{i}]' for i in range(n))+f'amix=inputs={n}:normalize=0,apad,atrim=duration=68,asplit=2[vo][key]',
        f'[{n}:a]atrim=duration=68,aresample=48000,volume=-14dB,afade=t=out:st=67.1:d=0.9[m]',
        '[m][key]sidechaincompress=threshold=0.035:ratio=3:attack=15:release=280[bed]',
        '[vo][bed]amix=inputs=2:normalize=0,acompressor=threshold=0.18:ratio=2.4:attack=4:release=95,apad,atrim=end=68[x]'
    ]
    return graph
