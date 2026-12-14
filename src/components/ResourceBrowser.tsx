"use client";

import {
  Button,
  Heading,
  Paragraph,
  Textfield,
} from "@digdir/designsystemet-react";
import { ArrowUpRight } from "iconoir-react";
import { useDeferredValue, useMemo, useState } from "react";
import {
  filterResources,
  type ResourceRecord,
  type ResourceTopicSummary,
} from "@/lib/resources";

type ResourceBrowserProps = {
  topics: ResourceTopicSummary[];
  resources: ResourceRecord[];
};

/**
 * Search and topic filters for /ressurser. Everything is filtered in client
 * state so the page URL never changes and the search field keeps focus.
 */
export function ResourceBrowser({
  topics,
  resources,
}: ResourceBrowserProps) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const deferredQuery = useDeferredValue(query);
  const matches = useMemo(
    () => filterResources(resources, { q: deferredQuery, topic }),
    [resources, deferredQuery, topic],
  );
  const hasFilter = Boolean(query.trim() || topic);
  const countLabel = `${matches.length} ${
    matches.length === 1 ? "ressurs" : "ressurser"
  }`;

  return (
    <>
      <div className="resource-search">
        <div className="resource-search__row">
          <div className="resource-search__field">
            <Textfield
              label="Søk i ressursene"
              type="search"
              value={query}
              placeholder="For eksempel lærling, stipend eller CV"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        <ul className="topic-chips" aria-label="Filtrer på tema">
          <li>
            <button
              type="button"
              className="topic-chip"
              aria-pressed={topic === ""}
              onClick={() => setTopic("")}
            >
              Alle
            </button>
          </li>
          {topics.map((item) => (
            <li key={item.slug}>
              <button
                type="button"
                className="topic-chip"
                aria-pressed={topic === item.slug}
                onClick={() => setTopic(item.slug)}
              >
                {item.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="resource-toolbar">
        <p className="result-count" aria-live="polite" aria-atomic="true">
          {countLabel}
        </p>
        {hasFilter ? (
          <Button
            type="button"
            variant="tertiary"
            data-size="sm"
            onClick={() => {
              setQuery("");
              setTopic("");
            }}
          >
            Nullstill filter
          </Button>
        ) : null}
      </div>

      {matches.length === 0 ? (
        <div className="notice" role="status">
          <p className="notice__title">
            Fant ingen ressurser. Prøv et annet søk.
          </p>
        </div>
      ) : (
        <div className="resource-grid">
          {matches.map((resource) => (
            <article className="resource-card" key={resource.id}>
              <span className="resource-card__topic">{resource.topicName}</span>
              <Heading level={2} data-size="xs">
                {resource.title}
              </Heading>
              <Paragraph>{resource.description}</Paragraph>
              <a
                className="resource-card__link"
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Åpne hos {resource.provider} (åpnes i ny fane)
                <ArrowUpRight width={16} height={16} aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
