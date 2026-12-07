import { Trash2 } from 'lucide-react'
import type { ContactChannel, DeclineAction } from '../lib/types'
import { Field, IconButton, inputClass } from './ui'

export interface CitationDraft {
  name: string
  anonymized_label: string
  is_deceased: boolean
  contact_name: string
  contact_email: string
  contact_whatsapp: string
  contact_channel: ContactChannel
  decline_action: DeclineAction
  no_contact_available: boolean
}

export const emptyCitation = (): CitationDraft => ({
  name: '',
  anonymized_label: 'uma pessoa próxima',
  is_deceased: false,
  contact_name: '',
  contact_email: '',
  contact_whatsapp: '',
  contact_channel: 'whatsapp',
  decline_action: 'anonymize',
  no_contact_available: false,
})

export function CitationForm({
  draft: d,
  onChange,
  onRemove,
}: {
  draft: CitationDraft
  onChange: (patch: Partial<CitationDraft>) => void
  onRemove: () => void
}) {
  return (
    <div className="mb-4 rounded-xl border border-line bg-paper/50 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="min-w-0 font-sans text-sm font-medium text-ink break-words">
          {d.name.trim() || 'Novo citado'}
        </span>
        <IconButton
          label="Remover pessoa citada"
          tone="danger"
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" />
        </IconButton>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome">
          <input
            value={d.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className={inputClass}
            placeholder="Nome da pessoa"
          />
        </Field>
        <Field label="Texto anônimo (se o nome for ocultado)">
          <input
            value={d.anonymized_label}
            onChange={(e) => onChange({ anonymized_label: e.target.value })}
            className={inputClass}
            placeholder="Ex.: um amigo da época"
          />
        </Field>
      </div>

      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 font-sans text-sm text-ink">
        <input
          type="checkbox"
          checked={d.is_deceased}
          onChange={(e) => onChange({ is_deceased: e.target.checked })}
          className="h-5 w-5 shrink-0 accent-brand"
        />
        <span>Pessoa falecida</span>
      </label>

      {d.is_deceased ? (
        <div className="mt-2 space-y-3">
          <Field label="Contato de um familiar ou pessoa próxima (para validar)">
            <input
              value={d.contact_name}
              onChange={(e) => onChange({ contact_name: e.target.value })}
              className={inputClass}
              placeholder="Nome do familiar"
            />
          </Field>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 font-sans text-sm leading-snug text-ink">
            <input
              type="checkbox"
              checked={d.no_contact_available}
              onChange={(e) =>
                onChange({ no_contact_available: e.target.checked })
              }
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
            />
            <span>
              Sem contato próximo disponível (publica já com nome anonimizado)
            </span>
          </label>
        </div>
      ) : (
        <div className="mt-2 space-y-3">
          <Field label="Como enviar o convite">
            <select
              value={d.contact_channel}
              onChange={(e) =>
                onChange({ contact_channel: e.target.value as ContactChannel })
              }
              className={inputClass}
            >
              <option value="whatsapp">WhatsApp (link)</option>
              <option value="email">E-mail</option>
              <option value="copy">Copiar link</option>
            </select>
          </Field>
          <Field
            label={
              d.contact_channel === 'email'
                ? 'E-mail da pessoa'
                : 'E-mail (opcional — notifica no app e por e-mail se já tiver conta)'
            }
          >
            <input
              type="email"
              value={d.contact_email}
              onChange={(e) => onChange({ contact_email: e.target.value })}
              className={inputClass}
              placeholder="email@exemplo.com"
            />
          </Field>
          <Field
            label="WhatsApp (opcional — DDD + número)"
            hint="Salvo apenas para você poder avisar essa pessoa diretamente no WhatsApp."
          >
            <input
              type="tel"
              value={d.contact_whatsapp}
              onChange={(e) => onChange({ contact_whatsapp: e.target.value })}
              className={inputClass}
              placeholder="Ex.: 11999998888"
            />
          </Field>
          <Field
            label="Se a pessoa recusar"
            hint="Define o que acontece com o nome dela."
          >
            <select
              value={d.decline_action}
              onChange={(e) =>
                onChange({ decline_action: e.target.value as DeclineAction })
              }
              className={inputClass}
            >
              <option value="anonymize">Anonimizar o nome</option>
              <option value="return_for_review">Devolver para revisão</option>
            </select>
          </Field>
        </div>
      )}
    </div>
  )
}
