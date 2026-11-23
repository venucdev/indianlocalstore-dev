import { useState, type FormEvent } from "react";

import { Icon } from "./Icon";

interface SearchBarProps {
  placeholder: string;
  initialValue?: string;
  onSearch: (query: string) => void;
}

export function SearchBar({ placeholder, initialValue = "", onSearch }: SearchBarProps) {
  const [query, setQuery] = useState(initialValue);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      onSearch(trimmed);
    }
  }

  return (
    <form className="search-bar" role="search" onSubmit={handleSubmit}>
      <Icon name="search" />
      <input
        className="search-bar__input"
        type="search"
        name="q"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        enterKeyHint="search"
      />
      <button type="submit" className="search-bar__submit" aria-label="Search">
        <Icon name="arrow_forward" />
      </button>
    </form>
  );
}
