def premix_graph(n):
    # Short watch tap on frame 0, two chimes as 10,000 appears.
    graph = []
    for i, (hz, ms, decay, gain) in enumerate([(1460,0,.021,.09),(880,5517,.084,.052),(1320,5620,.118,.04)]):
        graph.append(f'aevalsrc={gain}*sin(2*PI*{hz}*t)*exp(-t/{decay}):s=48000:d=0.55,afade=t=out:st=0.49:d=0.06,aformat=channel_layouts=stereo,adelay={ms}:all=1[t{i}]')
    graph += [
        ''.join(f'[v{i}]' for i in range(n))+f'amix=inputs={n}:normalize=0,apad,atrim=duration=72,asplit=2[vo][key]',
        f'[{n}:a]atrim=duration=72,aresample=48000,volume=-14dB,afade=t=out:st=71.1:d=0.9[m]',
        '[m][key]sidechaincompress=threshold=0.035:ratio=3:attack=15:release=280[bed]',
        '[vo][bed][t0][t1][t2]amix=inputs=5:normalize=0,acompressor=threshold=0.18:ratio=2.4:attack=4:release=95,apad,atrim=end=72[x]'
    ]
    return graph
