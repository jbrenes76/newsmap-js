import { useContext, useEffect, useState } from 'react';
import { getSnapshot } from '../sources/DominicanNews.js';
import { SearchContext } from '../SearchContext.js';
import { isSearchMatching } from '../isSearchMatching.js';

// One snapshot per refresh instead of eight category requests. The worker
// normalizes source links and assigns each article to a single category.
export function useCategoryItems(categories, refreshTime, edition, itemsPerCategory, weightMode = "sourceCount") {
    const [snapshot, setSnapshot] = useState(null);
    const [error, setError] = useState("");
    useEffect(() => {
        let cancelled = false, running = false;
        async function refresh() {
            if (running) return;
            running = true;
            try {
                const data = await getSnapshot();
                if (!cancelled) { setSnapshot(data); setError(""); }
            } catch {
                if (!cancelled) setError("No se pudo actualizar el mapa. Intenta nuevamente.");
            } finally { running = false; }
        }
        refresh();
        const id = setInterval(refresh, Math.max(60000,refreshTime || 300000));
        const retry = () => refresh();
        window.addEventListener("newsmap-refresh", retry);
        return () => { cancelled = true; clearInterval(id); window.removeEventListener("newsmap-refresh", retry); };
    }, [edition, refreshTime]);
    const now = Date.now();
    const weightingFns = {
        time: a => 1 / Math.max(60000, now - +new Date(a.publishedAt)),
        sourceCount: a => Math.max(1, a.sources.length),
        sources: (a,i) => Math.max(1, a.sources.length) / (i + 1),
        position: (_,i) => 1 / (i + 1),
    };
    const weight = weightingFns[weightMode] || weightingFns.sourceCount;
    const searchValue = useContext(SearchContext);
    const items = categories.map(id => {
        const cat = snapshot?.categories?.[id];
        if (!cat) return null;
        let articles = cat.articles.map((a, i) => ({...a, weight: weight(a, i), category: id}));
        if (searchValue.mode === "filter") articles = articles.filter(a => isSearchMatching(searchValue, a));
        articles.sort((a,b) => b.weight - a.weight);
        articles = articles.slice(0, Math.max(0,Number(itemsPerCategory) || 0));
        return {id,key: edition+"_"+id,name:cat.title,articles,weight:articles.reduce((t,a)=>t+a.weight,0)};
    }).filter(c => c && c.weight > 0).sort((a,b)=>b.weight-a.weight);
    return {items, snapshot, error};
}
