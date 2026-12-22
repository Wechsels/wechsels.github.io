type Hit = { title: string; description: string; url: string; tags: string; body: string; kind: string };
const box = document.querySelector<HTMLDialogElement>('#search-dialog')!;
const input = box.querySelector('input')!;
const results = box.querySelector<HTMLElement>('#search-results')!;
const status = box.querySelector<HTMLElement>('#search-status')!;
const zh = document.documentElement.lang.startsWith('zh');
let items: Hit[] | undefined;
let selected = -1;

function highlight(node: HTMLElement, text: string, terms: string[]) {
  const source = text.toLowerCase();
  let cursor = 0;
  while (cursor < text.length) {
    const next = terms.map(t => ({ t, at: source.indexOf(t, cursor) }))
      .filter(m => m.at >= 0).sort((a,b) => a.at - b.at)[0];
    if (!next) break;
    const mark = document.createElement('mark');
    mark.textContent = text.slice(next.at, next.at + next.t.length);
    node.append(text.slice(cursor, next.at), mark);
    cursor = next.at + next.t.length;
  }
  node.append(text.slice(cursor));
}

function render() {
  if (!items) return;
  const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.map(item => {
    const fields = [item.title, item.tags, item.kind, item.description, item.body].map(f => f.toLowerCase());
    const ranks = terms.map(t => fields.findIndex(f => f.includes(t)));
    return { item, score: ranks.includes(-1) ? -1 : ranks.reduce((sum,r) => sum + 5 - r, 0) };
  }).filter(m => m.score >= 0).sort((a,b) => b.score - a.score);
  status.textContent = !terms.length ? (zh ? '最近更新' : 'Latest')
    : !matches.length ? (zh ? '没有找到结果，试试更短的关键词。' : 'No matches. Try a shorter keyword.')
    : zh ? `找到 ${matches.length} 项` : `${matches.length} results`;
  selected = -1;
  results.replaceChildren();
  for (const { item } of terms.length ? matches : matches.slice(0, 5)) {
    const link = document.createElement('a');
    link.href = item.url;
    link.addEventListener('click', () => box.close());
    const title = document.createElement('strong');
    highlight(title, item.title, terms);
    const preview = document.createElement('p');
    const offset = terms.length ? item.body.toLowerCase().indexOf(terms[0]) : -1;
    const detail = offset < 0 ? item.description : (offset > 12 ? '…' : '') + item.body.slice(Math.max(0,offset-12), offset+95);
    highlight(preview, item.kind + ' · ' + detail, terms);
    link.append(title,preview);
    results.append(link);
  }
  results.scrollTop = 0;
}

async function openSearch() {
  if (document.querySelector('dialog[open]')) return;
  box.showModal();
  input.focus();
  input.select();
  if (!items) {
    status.textContent = zh ? '正在载入…' : 'Loading…';
    try {
      const response = await fetch(box.dataset.src!);
      if (!response.ok) throw new Error();
      items = await response.json();
    } catch {
      status.textContent = zh ? '索引加载失败，请检查网络后重新打开搜索。' : 'Index unavailable. Check your connection and reopen search.';
    }
  }
  render();
}
document.querySelector('#open-search')!.addEventListener('click', openSearch);
input.addEventListener('input',render);
box.querySelector('button')!.onclick = () => box.close();
box.addEventListener('click', e => {
  const rect = box.getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) box.close();
});
document.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSearch();
  }
  if (!box.open || event.target !== input || !results.childElementCount) return;
  const links = results.querySelectorAll('a');
  if (event.key === 'Enter') return links[Math.max(0,selected)].click();
  if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  links[selected]?.classList.remove('selected');
  selected = (selected < 0 && event.key === 'ArrowUp') ? links.length - 1 :
    (selected + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
  links[selected].classList.add('selected');
  links[selected].scrollIntoView({block:'nearest',behavior:'instant'});
});
export {};
