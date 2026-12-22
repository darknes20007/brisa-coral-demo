import { Search, X } from 'lucide-react';

export function CategoryBar({
  categories,
  activeCategory,
  onSelectCategory,
  searchQuery,
  onChangeSearch,
  categoryCounts,
}) {
  return (
    <section className="category-section" aria-label="Filtros del menú">
      <div className="container">
        <div className="search-wrap">
          <Search size={17} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            name="menuSearch"
            autoComplete="off"
            spellCheck={false}
            className="search-input"
            placeholder="Buscar platos, empanadas, jugos…"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            aria-label="Buscar en el menú"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              onClick={() => onChangeSearch('')}
              aria-label="Limpiar búsqueda"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="category-pills" role="tablist" aria-label="Categorías del menú">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat}
              className={`cat-pill ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => onSelectCategory(cat)}
            >
              <span>{cat}</span>
              <span className="cat-count tabular">{categoryCounts[cat] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
