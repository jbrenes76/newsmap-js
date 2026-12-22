import React, { useEffect, useState } from 'react';
import GridMap from './GridMap.jsx';
import TreeMap from './TreeMap.jsx';
import TreeMapMixed from './TreeMapMixed.jsx';
import Article from './Article.jsx';

import { useCategoryItems } from './useCategoryItems.js';


/**
 * @typedef Source
 * @prop {string} id
 * @prop {string} title
 * @prop {string} name
 * @prop {string} url
 */

/**
 * @typedef Article
 * @prop {string} id
 * @prop {string} category
 * @prop {string} title
 * @prop {string} url
 * @prop {string} publishedAt
 * @prop {string} imageURL
 * @prop {Source[]} sources
 * @prop {number} weight
 */

/**
 * @typedef Category
 * @prop {string} id
 * @prop {string} key
 * @prop {string} name
 * @prop {number} loadedAt
 * @prop {Article[]} articles
 * @prop {number} weight
 */

/**
 * @param {object} props
 * @param {string} props.edition
 * @param {"tree"|"grid"|"tree_mixed"} props.mode
 * @param {"time"|"sourceCount"|"sources"|"position"} props.weightingMode
 * @param {string[]} props.categories
 * @param {{[category: string]: string}} props.colours
 * @param {boolean} props.showImages
 * @param {boolean} props.showGradient
 * @param {number} props.itemsPerCategory
 * @param {number} props.refreshTime
 * @param {boolean} props.newTab
 * @param {(article: Article, e: import('react').MouseEvent) => void} props.onArticleClick
 */
function Edition({
  edition,
  categories,
  mode,
  weightingMode,
  showImages,
  showGradient,
  colours,
  itemsPerCategory,
  newTab,
  refreshTime,
  onArticleClick,
}) {
  const {items, snapshot, error} = useCategoryItems(categories, refreshTime, edition, itemsPerCategory, weightingMode);

  // Fast visual update
  // (Article sizes update every 60 seconds, doesn't refetch)
  useFastVisualRefresh(weightingMode === "time", 60 * 1000);

  const validFeeds = snapshot?.sourceStatus.filter(source => source.status === "ok").length ?? 0;
  const checked = snapshot ? new Date(snapshot.updatedAt).toLocaleTimeString("es-DO", {timeZone:"America/Santo_Domingo", hour:"2-digit", minute:"2-digit"}) : "";
  const status = error || (snapshot ? (snapshot.stale ? "Datos en caché · " : snapshot.partial ? "Actualización parcial · " : "") +
    validFeeds + "/" + snapshot.sourceStatus.length + " fuentes RSS disponibles · " + checked + " AST" : "Cargando titulares dominicanos…");

  const Map = {
    "tree": TreeMap,
    "grid": GridMap,
    "tree_mixed": TreeMapMixed,
  }[mode];

  return (
    <div className="Rd-map-frame">
      <div className="Rd-status" role="status">
        <span>{status}</span>
        <button type="button" onClick={() => window.dispatchEvent(new Event("newsmap-refresh"))}>Actualizar</button>
      </div>
      <div className="Rd-map-content">
      {items.length ? <Map
      items={items}
      itemRender={props => (
        <Article
          showImage={showImages}
          showGradient={showGradient}
          colours={colours}
          newTab={newTab}
          onClick={e => onArticleClick(props.item, e)}
          {...props}
        />
      )}
    /> : <div className="Rd-empty">{error ? "Sin titulares disponibles." : snapshot ? "No hay titulares en las categorías seleccionadas." : "Consultando fuentes RSS…"}</div>}
      </div>
    </div>
  );
}

export default Edition;

/**
 * Forces re-render every `timeout` milliseconds
 * @param {boolean} enable
 */
function useFastVisualRefresh(enable, timeout = 10 * 1000) {
  const [, setCounter] = useState(0);

  useEffect(() => {
    if (enable) {
      const interval = setInterval(() => {
        setCounter(counter => counter + 1);
      }, timeout);
      return () => clearInterval(interval);
    }
  }, [enable, timeout]);
}


