"use client";

import { Field, Heading, Label, Paragraph, Select, Textfield } from "@digdir/designsystemet-react";
import { useDeferredValue, useMemo, useState } from "react";
import type { AuditLogRecord } from "@/lib/adminOverviewService";
import { formatDate, formatTime } from "@/lib/time";

type AuditLogListProps = {
  initialEntries: AuditLogRecord[];
};

function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

export function AuditLogList({ initialEntries }: AuditLogListProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [action, setAction] = useState("all");
  const [date, setDate] = useState("");

  const actions = useMemo(
    () =>
      [...new Set(initialEntries.map((entry) => entry.action))].sort((a, b) =>
        a.localeCompare(b, "nb-NO"),
      ),
    [initialEntries],
  );

  const visible = useMemo(() => {
    const needle = deferredQuery.trim().toLocaleLowerCase("nb-NO");

    return initialEntries.filter((entry) => {
      if (action !== "all" && entry.action !== action) return false;
      if (date && dayOf(entry.createdAt) !== date) return false;
      if (!needle) return true;

      return [
        entry.action,
        entry.entityType,
        entry.entityId,
        entry.actorName ?? "",
      ]
        .join(" ")
        .toLocaleLowerCase("nb-NO")
        .includes(needle);
    });
  }, [initialEntries, deferredQuery, action, date]);

  return (
    <>
      <Heading level={1} data-size="xl">
        Logg
      </Heading>
      <Paragraph data-size="lg">
        De siste {initialEntries.length} hendelsene. Loggen er skrivebeskyttet.
      </Paragraph>

      <div className="advisor-toolbar__row">
        <Textfield
          label="Søk"
          placeholder="Handling, type eller aktør"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Field>
          <Label>Handling</Label>
          <Select value={action} onChange={(event) => setAction(event.target.value)}>
            <Select.Option value="all">Alle handlinger</Select.Option>
            {actions.map((item) => (
              <Select.Option value={item} key={item}>
                {item}
              </Select.Option>
            ))}
          </Select>
        </Field>
        <Textfield
          label="Dato"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </div>

      <p className="result-count" aria-live="polite">
        {visible.length === 1 ? "1 hendelse vises" : `${visible.length} hendelser vises`}
      </p>

      {visible.length === 0 ? (
        <div className="notice">
          <p className="notice__title">Ingen hendelser passer</p>
          <p>Prøv et annet søk eller en annen dato.</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <caption className="visually-hidden">
              Revisjonslogg, nyeste først
            </caption>
            <thead>
              <tr>
                <th scope="col">Tid</th>
                <th scope="col">Aktør</th>
                <th scope="col">Handling</th>
                <th scope="col">Objekt</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((entry) => {
                const at = new Date(entry.createdAt);

                return (
                  <tr key={entry.id}>
                    <td>
                      {formatDate(at)} kl. {formatTime(at)}
                    </td>
                    <td>{entry.actorName ?? "Systemet"}</td>
                    <td>{entry.action}</td>
                    <td>
                      {entry.entityType} #{entry.entityId}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
