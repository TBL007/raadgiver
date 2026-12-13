"use client";

import {
  Button,
  Dialog,
  Field,
  Heading,
  Label,
  Paragraph,
  Select,
  Switch,
  Textfield,
} from "@digdir/designsystemet-react";
import { EditPencil, Plus, Trash } from "iconoir-react";
import { useDeferredValue, useMemo, useRef, useState, type FormEvent } from "react";
import type { AdminResourceData, AdminResourceTopic } from "@/lib/adminResourceService";
import type { ResourceType } from "@/db/schema";

type ResourceAdminProps = {
  initialData: AdminResourceData;
};

type TopicForm = {
  name: string;
  slug: string;
  description: string;
  sortOrder: string;
  active: boolean;
};

type ResourceForm = {
  topicId: string;
  title: string;
  description: string;
  url: string;
  provider: string;
  type: ResourceType;
  sortOrder: string;
  active: boolean;
};

type DeleteTarget =
  | { kind: "topic"; id: number; label: string }
  | { kind: "resource"; id: number; label: string };

const TYPES: Array<{ value: ResourceType; label: string }> = [
  { value: "guide", label: "Veiledning" },
  { value: "service", label: "Tjeneste" },
  { value: "video", label: "Video" },
  { value: "tool", label: "Verktøy" },
];

function emptyTopic(): TopicForm {
  return { name: "", slug: "", description: "", sortOrder: "0", active: true };
}

function emptyResource(topicId?: number): ResourceForm {
  return {
    topicId: topicId ? String(topicId) : "",
    title: "",
    description: "",
    url: "",
    provider: "",
    type: "guide",
    sortOrder: "0",
    active: true,
  };
}

function errorText(data: {
  error?: string;
  issues?: Array<{ message: string }>;
}): string {
  if (data.issues?.length) {
    return data.issues.map((issue) => issue.message).join(" ");
  }

  switch (data.error) {
    case "duplicate":
      return "Navnet eller kortnavnet er allerede i bruk.";
    case "invalidSelection":
      return "Temaet har ressurser og kan ikke slettes.";
    case "notFound":
      return "Fant ikke det du prøvde å endre. Oppdater siden.";
    default:
      return "Noe gikk galt. Prøv igjen om et øyeblikk.";
  }
}

export function ResourceAdmin({ initialData }: ResourceAdminProps) {
  const [data, setData] = useState(initialData);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [topicFilter, setTopicFilter] = useState("all");
  const [topicForm, setTopicForm] = useState<TopicForm>(emptyTopic);
  const [resourceForm, setResourceForm] = useState<ResourceForm>(() =>
    emptyResource(initialData.topics[0]?.id),
  );
  const [editingTopic, setEditingTopic] = useState<number | null>(null);
  const [editingResource, setEditingResource] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const visibleResources = useMemo(() => {
    const needle = deferredQuery.trim().toLocaleLowerCase("nb-NO");

    return data.resources.filter((item) => {
      if (topicFilter !== "all" && String(item.topicId) !== topicFilter) {
        return false;
      }

      if (!needle) return true;

      return [item.title, item.description, item.provider, item.url]
        .join(" ")
        .toLocaleLowerCase("nb-NO")
        .includes(needle);
    });
  }, [data.resources, deferredQuery, topicFilter]);

  async function refresh() {
    const response = await fetch("/api/admin/resources", { cache: "no-store" });

    if (response.ok) {
      setData((await response.json()) as AdminResourceData);
    }
  }

  async function send(
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: unknown,
  ): Promise<boolean> {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        issues?: Array<{ message: string }>;
      };
      setError(errorText(payload));
      return false;
    }

    await refresh();
    return true;
  }

  async function saveTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      const ok = await send(
        editingTopic
          ? `/api/admin/resource-topics/${editingTopic}`
          : "/api/admin/resource-topics",
        editingTopic ? "PATCH" : "POST",
        {
          name: topicForm.name,
          slug: topicForm.slug,
          description: topicForm.description.trim() || null,
          sortOrder: Number(topicForm.sortOrder) || 0,
          active: topicForm.active,
        },
      );

      if (ok) {
        setMessage(editingTopic ? "Temaet er lagret." : "Temaet er opprettet.");
        setEditingTopic(null);
        setTopicForm(emptyTopic());
      }
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      const ok = await send(
        editingResource
          ? `/api/admin/resources/${editingResource}`
          : "/api/admin/resources",
        editingResource ? "PATCH" : "POST",
        {
          topicId: Number(resourceForm.topicId),
          title: resourceForm.title,
          description: resourceForm.description,
          url: resourceForm.url,
          provider: resourceForm.provider,
          type: resourceForm.type,
          sortOrder: Number(resourceForm.sortOrder) || 0,
          active: resourceForm.active,
        },
      );

      if (ok) {
        setMessage(
          editingResource ? "Ressursen er lagret." : "Ressursen er opprettet.",
        );
        setEditingResource(null);
        setResourceForm(emptyResource(data.topics[0]?.id));
      }
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;

    setSubmitting(true);
    setError(null);

    try {
      const ok = await send(
        deleteTarget.kind === "topic"
          ? `/api/admin/resource-topics/${deleteTarget.id}`
          : `/api/admin/resources/${deleteTarget.id}`,
        "DELETE",
      );

      if (ok) {
        setMessage("Slettet.");
        deleteDialogRef.current?.close();
        setDeleteTarget(null);
      }
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  function editTopic(topic: AdminResourceTopic) {
    setEditingTopic(topic.id);
    setTopicForm({
      name: topic.name,
      slug: topic.slug,
      description: topic.description ?? "",
      sortOrder: String(topic.sortOrder),
      active: topic.active,
    });
    setError(null);
  }

  return (
    <>
      <Heading level={1} data-size="xl">
        Ressurser
      </Heading>
      <Paragraph data-size="lg">
        Temaer og lenker som vises på <code>/ressurser</code>. Endringer slår
        inn med en gang, uten ny bygging.
      </Paragraph>

      {message ? (
        <div className="notice notice--success" role="status">
          <p className="notice__title">{message}</p>
        </div>
      ) : null}

      {error ? (
        <div className="notice notice--error" role="alert">
          <p className="notice__title">{error}</p>
        </div>
      ) : null}

      <section className="availability-section" aria-labelledby="topic-form-heading">
        <Heading level={2} data-size="md" id="topic-form-heading">
          {editingTopic ? "Endre tema" : "Nytt tema"}
        </Heading>

        <form className="availability-form" onSubmit={saveTopic} noValidate>
          <div className="availability-form__grid">
            <Textfield
              label="Navn"
              value={topicForm.name}
              required
              onChange={(event) =>
                setTopicForm((current) => ({ ...current, name: event.target.value }))
              }
            />
            <Textfield
              label="Kortnavn (brukes i adressen)"
              value={topicForm.slug}
              required
              onChange={(event) =>
                setTopicForm((current) => ({ ...current, slug: event.target.value }))
              }
            />
            <Textfield
              label="Beskrivelse (valgfritt)"
              value={topicForm.description}
              onChange={(event) =>
                setTopicForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
            <Textfield
              label="Sortering"
              type="number"
              min={0}
              value={topicForm.sortOrder}
              onChange={(event) =>
                setTopicForm((current) => ({
                  ...current,
                  sortOrder: event.target.value,
                }))
              }
            />
          </div>

          <Switch
            label="Temaet er aktivt"
            checked={topicForm.active}
            onChange={(event) =>
              setTopicForm((current) => ({ ...current, active: event.target.checked }))
            }
          />

          <div className="button-row">
            <Button type="submit" loading={submitting} disabled={submitting}>
              {editingTopic ? "Lagre tema" : "Opprett tema"}
            </Button>
            {editingTopic ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditingTopic(null);
                  setTopicForm(emptyTopic());
                }}
              >
                Avbryt
              </Button>
            ) : null}
          </div>
        </form>

        <ul className="availability-group">
          {data.topics.map((topic) => (
            <li key={topic.id}>
              <div className="availability-item__text">
                <strong>{topic.name}</strong>
                <span>
                  {topic.slug} · {topic.resourceCount} ressurser ·{" "}
                  {topic.active ? "Aktiv" : "Deaktivert"}
                </span>
              </div>
              <div className="row-actions">
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  onClick={() => editTopic(topic)}
                >
                  <EditPencil width={16} height={16} aria-hidden="true" />
                  Rediger
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  data-color="danger"
                  onClick={() => {
                    setDeleteTarget({ kind: "topic", id: topic.id, label: topic.name });
                    setError(null);
                    deleteDialogRef.current?.showModal();
                  }}
                >
                  <Trash width={16} height={16} aria-hidden="true" />
                  Slett
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="availability-section" aria-labelledby="resource-form-heading">
        <Heading level={2} data-size="md" id="resource-form-heading">
          {editingResource ? "Endre ressurs" : "Ny ressurs"}
        </Heading>

        <form className="availability-form" onSubmit={saveResource} noValidate>
          <div className="availability-form__grid">
            <Field>
              <Label>Tema</Label>
              <Select
                value={resourceForm.topicId}
                onChange={(event) =>
                  setResourceForm((current) => ({
                    ...current,
                    topicId: event.target.value,
                  }))
                }
              >
                <Select.Option value="">Velg tema</Select.Option>
                {data.topics.map((topic) => (
                  <Select.Option value={String(topic.id)} key={topic.id}>
                    {topic.name}
                  </Select.Option>
                ))}
              </Select>
            </Field>
            <Textfield
              label="Tittel"
              value={resourceForm.title}
              required
              onChange={(event) =>
                setResourceForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
            />
            <Textfield
              label="Lenke"
              type="url"
              placeholder="https://"
              value={resourceForm.url}
              required
              onChange={(event) =>
                setResourceForm((current) => ({ ...current, url: event.target.value }))
              }
            />
            <Textfield
              label="Utgiver"
              value={resourceForm.provider}
              required
              onChange={(event) =>
                setResourceForm((current) => ({
                  ...current,
                  provider: event.target.value,
                }))
              }
            />
            <Field>
              <Label>Type</Label>
              <Select
                value={resourceForm.type}
                onChange={(event) =>
                  setResourceForm((current) => ({
                    ...current,
                    type: event.target.value as ResourceType,
                  }))
                }
              >
                {TYPES.map((type) => (
                  <Select.Option value={type.value} key={type.value}>
                    {type.label}
                  </Select.Option>
                ))}
              </Select>
            </Field>
            <Textfield
              label="Sortering"
              type="number"
              min={0}
              value={resourceForm.sortOrder}
              onChange={(event) =>
                setResourceForm((current) => ({
                  ...current,
                  sortOrder: event.target.value,
                }))
              }
            />
          </div>

          <Textfield
            label="Beskrivelse"
            multiline
            value={resourceForm.description}
            required
            onChange={(event) =>
              setResourceForm((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />

          <Switch
            label="Ressursen er aktiv"
            checked={resourceForm.active}
            onChange={(event) =>
              setResourceForm((current) => ({
                ...current,
                active: event.target.checked,
              }))
            }
          />

          <div className="button-row">
            <Button type="submit" loading={submitting} disabled={submitting}>
              <Plus width={16} height={16} aria-hidden="true" />
              {editingResource ? "Lagre ressurs" : "Opprett ressurs"}
            </Button>
            {editingResource ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditingResource(null);
                  setResourceForm(emptyResource(data.topics[0]?.id));
                }}
              >
                Avbryt
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      <section className="availability-section" aria-labelledby="resource-list-heading">
        <Heading level={2} data-size="md" id="resource-list-heading">
          Alle ressurser
        </Heading>

        <div className="advisor-toolbar__row">
          <Textfield
            label="Søk"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Field>
            <Label>Tema</Label>
            <Select
              value={topicFilter}
              onChange={(event) => setTopicFilter(event.target.value)}
            >
              <Select.Option value="all">Alle temaer</Select.Option>
              {data.topics.map((topic) => (
                <Select.Option value={String(topic.id)} key={topic.id}>
                  {topic.name}
                </Select.Option>
              ))}
            </Select>
          </Field>
        </div>

        <p className="result-count" aria-live="polite">
          {visibleResources.length === 1
            ? "1 ressurs vises"
            : `${visibleResources.length} ressurser vises`}
        </p>

        {visibleResources.length === 0 ? (
          <div className="notice">
            <p className="notice__title">Ingen ressurser passer</p>
            <p>Prøv et annet søk eller et annet tema.</p>
          </div>
        ) : (
          <ul className="availability-group">
            {visibleResources.map((item) => (
              <li key={item.id}>
                <div className="availability-item__text">
                  <strong>{item.title}</strong>
                  <span>
                    {item.topicName} · {item.provider} ·{" "}
                    {item.active ? "Aktiv" : "Deaktivert"}
                  </span>
                  <span>{item.url}</span>
                </div>
                <div className="row-actions">
                  <Button
                    type="button"
                    variant="tertiary"
                    data-size="sm"
                    onClick={() => {
                      setEditingResource(item.id);
                      setResourceForm({
                        topicId: String(item.topicId),
                        title: item.title,
                        description: item.description,
                        url: item.url,
                        provider: item.provider,
                        type: item.type,
                        sortOrder: String(item.sortOrder),
                        active: item.active,
                      });
                      setError(null);
                    }}
                  >
                    <EditPencil width={16} height={16} aria-hidden="true" />
                    Rediger
                  </Button>
                  <Button
                    type="button"
                    variant="tertiary"
                    data-size="sm"
                    data-color="danger"
                    onClick={() => {
                      setDeleteTarget({
                        kind: "resource",
                        id: item.id,
                        label: item.title,
                      });
                      setError(null);
                      deleteDialogRef.current?.showModal();
                    }}
                  >
                    <Trash width={16} height={16} aria-hidden="true" />
                    Slett
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        ref={deleteDialogRef}
        id="resource-delete-dialog"
        closeButton="Lukk"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="dialog-form">
          <Heading level={2} data-size="sm">
            Slette {deleteTarget?.label}?
          </Heading>
          <Paragraph>
            Et tema som har ressurser kan ikke slettes. Deaktiver det i stedet.
          </Paragraph>
          <div className="dialog-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => deleteDialogRef.current?.close()}
              disabled={submitting}
            >
              Avbryt
            </Button>
            <Button
              type="button"
              data-color="danger"
              onClick={confirmDelete}
              loading={submitting}
              disabled={submitting}
            >
              Slett
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
