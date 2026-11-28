import { Trash2 } from 'lucide-react'
import type { ContactChannel, DeclineAction } from '../lib/types'
import { Field, inputClass } from './ui'

export interface CitationDraft {
  name: string
  anonymized_label: string
  is_deceased: boolean
  contact_name: string
  contact_email: string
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
    <div className="mb-4 rounded-lg border border-line bg-paper/50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-medium text-ink">
          {d.name.trim() || 'Novo citado'}
        </span>
        <button
          onClick={onRemove}
          className="text-ink-soft hover:text-red-700"
          title="Remover"
        >
          <Trash2 className="h-4 w-4" />
        </button>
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

      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={d.is_deceased}
          onChange={(e) => onChange({ is_deceased: e.target.checked })}
          className="accent-brand"
        />
        Pessoa falecida
      </label>

      {d.is_deceased ? (
        <div className="mt-3 space-y-3">
          <Field label="Contato de um familiar ou pessoa próxima (para validar)">
            <input
              value={d.contact_name}
              onChange={(e) => onChange({ contact_name: e.target.value })}
              className={inputClass}
              placeholder="Nome do familiar"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={d.no_contact_available}
              onChange={(e) => onChange({ no_contact_available: e.target.checked })}
              className="accent-brand"
            />
            Sem contato próximo disponível (publica já com nome anonimizado)
          </label>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <Field label="Como enviar o convite">
            <select
              value={d.contact_channel}
              onChange={(e) => onChange({ contact_channel: e.target.value as ContactChannel })}
              className={inputClass}
            >
              <option value="whatsapp">WhatsApp (link)</option>
              <option value="email">E-mail</option>
              <option value="copy">Copiar link</option>
            </select>
          </Field>
          {d.contact_channel === 'email' && (
            <Field label="E-mail da pessoa">
              <input
                type="email"
                value={d.contact_email}
                onChange={(e) => onChange({ contact_email: e.target.value })}
                className={inputClass}
                placeholder="email@exemplo.com"
              />
            </Field>
          )}
          <Field label="Se a pessoa recusar" hint="Define o que acontece com o nome dela.">
            <select
              value={d.decline_action}
              onChange={(e) => onChange({ decline_action: e.target.value as DeclineAction })}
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
