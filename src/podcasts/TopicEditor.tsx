import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Overlay } from '../components/Overlay';
import type { Show } from './catalog';

export type PodcastGroup = { id: string; name: string; ids: number[] };

export function TopicEditor({
  groups,
  shows,
  initial,
  save,
  reset,
  close,
}: {
  groups: PodcastGroup[];
  shows: Show[];
  initial: 'list' | 'new' | PodcastGroup;
  save: (next: PodcastGroup[], selectId?: string) => void;
  reset: () => void;
  close: () => void;
}) {
  const fresh = (): PodcastGroup => ({ id: 'pod-' + Date.now().toString(36), name: '', ids: [] });
  const [draft, setDraft] = useState<PodcastGroup | undefined>(() =>
    initial === 'new' ? fresh() : initial === 'list' ? undefined : { ...initial, ids: [...initial.ids] },
  );
  const [query, setQuery] = useState('');
  const [remove, setRemove] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  function edit(group?: PodcastGroup) {
    setQuery('');
    setRemove(false);
    setConfirmReset(false);
    setDraft(group ? { ...group, ids: [...group.ids] } : undefined);
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= groups.length) return;
    const next = [...groups];
    [next[index], next[target]] = [next[target], next[index]];
    save(next);
  }

  const saved = !!draft && groups.some((g) => g.id === draft.id);
  const trimmed = draft?.name.trim() ?? '';
  const duplicate =
    !!draft &&
    (trimmed === '全部' ||
      groups.some((g) => g.id !== draft.id && g.name.toLowerCase() === trimmed.toLowerCase()));
  const reason = !draft
    ? ''
    : !trimmed
      ? '请填写分类名称'
      : duplicate
        ? '该名称已被使用'
        : !draft.ids.length
          ? '请至少选择一个节目'
          : '';
  const filtered = shows.filter((s) =>
    (s.name + ' ' + s.author).toLowerCase().includes(query.trim().toLowerCase()),
  );

  const title = !draft
    ? confirmReset
      ? '恢复默认分类'
      : '管理播客分类'
    : remove
      ? '删除分类'
      : saved
        ? '编辑分类'
        : '新建分类';

  return (
    <Overlay title={title} close={close} kind="group-editor pod-topic-editor">
      {!draft ? (
        confirmReset ? (
          <>
            <p>恢复为默认的「科技、商业、科学、人文、成长」5 个分类？已订阅的播客不会受影响。</p>
            <div className="edit-actions">
              <button type="button" onClick={() => setConfirmReset(false)}>
                取消
              </button>
              <button
                type="button"
                className="group-add"
                onClick={() => {
                  reset();
                  close();
                }}
              >
                确认恢复
              </button>
            </div>
          </>
        ) : (
          <>
            {groups.map((g, index) => (
              <div className="pod-group-item" key={g.id}>
                <button
                  type="button"
                  className="group-row"
                  aria-label={'编辑分类 ' + g.name}
                  onClick={() => edit(g)}
                >
                  <strong>{g.name}</strong>
                  <small>{g.ids.length} 档</small>
                  <Pencil size={15} />
                </button>
                <div className="pod-group-order">
                  <button
                    type="button"
                    aria-label={'上移 ' + g.name}
                    title="上移"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={'下移 ' + g.name}
                    title="下移"
                    disabled={index === groups.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                </div>
              </div>
            ))}
            {!groups.length && <p>当前还没有自定义分类，可以新建一个或恢复默认。</p>}
            <button type="button" className="group-add" onClick={() => edit(fresh())}>
              <Plus size={17} />
              新建分类
            </button>
            <div className="edit-actions pod-list-footer">
              <button
                type="button"
                className="pod-reset-btn"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={15} />
                恢复默认
              </button>
              <button type="button" onClick={close}>
                完成
              </button>
            </div>
            <p>可自由新建、改名、排序或调整每个分类包含的播客（支持已订阅节目）。</p>
          </>
        )
      ) : remove ? (
        <>
          <p>删除「{draft.name}」分类？里面的节目仍保留在「全部」与订阅中。</p>
          <div className="edit-actions">
            <button type="button" onClick={() => setRemove(false)}>
              取消
            </button>
            <button
              type="button"
              className="delete-group"
              onClick={() => {
                save(groups.filter((g) => g.id !== draft.id));
                edit();
              }}
            >
              确认删除
            </button>
          </div>
        </>
      ) : (
        <>
          <input
            aria-label="分类名称"
            placeholder="分类名称（如：AI 访谈、通勤必听）"
            maxLength={12}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          <input
            className="pod-member-search"
            aria-label="筛选候选播客"
            placeholder="查找节目名或主播"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="member-list">
            {filtered.map((s) => {
              const selected = draft.ids.includes(s.id);
              return (
                <button
                  type="button"
                  className="group-row"
                  key={s.id}
                  aria-pressed={selected}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      ids: selected ? draft.ids.filter((id) => id !== s.id) : [...draft.ids, s.id],
                    })
                  }
                >
                  <span className="pod-member-thumb">
                    {s.image ? <img src={s.image} alt="" loading="lazy" /> : Array.from(s.name)[0]}
                  </span>
                  <span className="pod-member-copy">
                    <strong>{s.name}</strong>
                    <small>{s.author}</small>
                  </span>
                  {selected && <Check size={17} />}
                </button>
              );
            })}
            {!filtered.length && <p>没有匹配的节目。可在搜索框查找并订阅更多播客。</p>}
          </div>
          <div className="edit-count" role="status">
            {reason || '已选 ' + draft.ids.length + ' 档'}
          </div>
          <div className="edit-actions">
            {saved && (
              <button
                type="button"
                className="delete-group"
                aria-label="删除分类"
                onClick={() => setRemove(true)}
              >
                <Trash2 size={16} />
                删除
              </button>
            )}
            <button type="button" onClick={() => edit()}>
              返回
            </button>
            <button
              type="button"
              className="group-add"
              disabled={!!reason}
              onClick={() => {
                const group = { ...draft, name: trimmed };
                const next = saved
                  ? groups.map((g) => (g.id === draft.id ? group : g))
                  : [...groups, group];
                save(next, group.id);
                close();
              }}
            >
              保存
            </button>
          </div>
        </>
      )}
    </Overlay>
  );
}
