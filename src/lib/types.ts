export type Visibility = 'public' | 'family_cited' | 'private' | 'legacy_vault'

export type PhotoVisibility = 'story' | 'author_cited'

export type PhotoBucket = 'story-photos-public' | 'story-photos-private'

export type CategoryId =
  | 'raizes_familia'
  | 'trabalho_oficio'
  | 'viradas_vida'
  | 'amizades_encontros'
  | 'reflexoes_cartas'
  | 'outro_cotidiano'

export type CitationStatus =
  | 'pending'
  | 'approved'
  | 'declined'
  | 'expired_anonymized'
  | 'anonymized'

export type ContactChannel = 'whatsapp' | 'email' | 'copy'
export type DeclineAction = 'anonymize' | 'return_for_review'
export type LayerType = 'author_note' | 'counterpart_complement' | 'reader_comment'

export type NotificationType =
  | 'cited_in_story'
  | 'story_new_citation'
  | 'citation_approved'
  | 'citation_declined'
  | 'citation_adjust_requested'
  | 'story_reply'
  | 'author_note'
  | 'interaction_request'
  | 'interaction_approved'
  | 'interaction_declined'
  | 'who_contribution'

export interface AppNotification {
  id: string
  user_id: string
  actor_id: string | null
  type: NotificationType
  title: string
  body: string | null
  link: string
  story_id: string | null
  read_at: string | null
  created_at: string
}

export type InteractionStatus = 'pending' | 'approved' | 'declined'

export interface InteractionApproval {
  id: string
  request_id: string
  approver_id: string
  role: 'author' | 'counterpart'
  decision: InteractionStatus
  decided_at: string | null
  created_at: string
  profiles?: { display_name: string } | null
}

export interface StoryInteractionRequest {
  id: string
  story_id: string
  requester_id: string
  message: string
  status: InteractionStatus
  created_at: string
  resolved_at: string | null
  profiles?: { display_name: string } | null
  story_interaction_approvals?: InteractionApproval[]
}

export interface Profile {
  id: string
  display_name: string
  avatar_url: string | null
  bio: string | null
  pass_the_baton: boolean
  is_admin?: boolean
  whatsapp?: string | null
  email_notifications?: boolean
  last_active_at: string | null
  created_at: string
}

export interface Heir {
  id: string
  author_id: string
  name: string
  email: string
  created_at: string
}

export interface Story {
  id: string
  author_id: string
  title: string
  body: string
  category: CategoryId
  era: string
  visibility: Visibility
  photo_bucket: PhotoBucket | null
  photo_path: string | null
  photo_visibility: PhotoVisibility
  photo_caption: string
  published_at: string
  locked_at: string
  created_at: string
  updated_at: string
}

export interface StoryCitation {
  id: string
  story_id: string
  name: string
  anonymized_label: string
  is_deceased: boolean
  contact_name: string | null
  contact_email: string | null
  contact_whatsapp?: string | null
  contact_channel: ContactChannel
  decline_action: DeclineAction
  no_contact_available: boolean
  status: CitationStatus
  invite_token: string
  invited_at: string
  expires_at: string
  responded_at: string | null
  note_to_author: string | null
  counterpart_profile_id: string | null
  layer_id: string | null
  created_at: string
}

export interface StoryCitationPublic {
  id: string
  story_id: string
  layer_id: string | null
  is_deceased: boolean
  contact_channel: ContactChannel
  decline_action: DeclineAction
  no_contact_available: boolean
  status: CitationStatus
  effective_status: CitationStatus
  invited_at: string
  expires_at: string
  responded_at: string | null
  note_to_author: string | null
  counterpart_profile_id: string | null
  created_at: string
  display_name: string
}

export interface StoryLayer {
  id: string
  story_id: string
  author_id: string
  citation_id: string | null
  layer_type: LayerType
  body: string
  created_at: string
}

export interface InviteContext {
  citation_id: string
  story_id: string
  story_title: string
  story_body: string
  story_category: CategoryId
  story_era: string
  story_visibility: Visibility
  author_name: string
  citation_name: string
  citation_is_deceased: boolean
  citation_status: CitationStatus
  citation_expires_at: string
  citation_decline_action: DeclineAction
}

export type WhoTone = 'affective' | 'story' | 'direct'
export type WhoChannel = 'whatsapp' | 'email' | 'copy' | 'social'
export type WhoInviteStatus = 'pending' | 'submitted' | 'expired'
export type WhoContributionStatus = 'pending' | 'approved' | 'archived'

export interface WhoInvite {
  id: string
  owner_id: string
  guest_name: string | null
  guest_email: string | null
  channel: WhoChannel
  tone: WhoTone
  message: string
  invite_token: string
  status: WhoInviteStatus
  created_at: string
  expires_at: string
  responded_at: string | null
}

export interface WhoContribution {
  id: string
  invite_id: string
  owner_id: string
  guest_name: string | null
  relationship: string | null
  context_note: string | null
  body: string
  status: WhoContributionStatus
  created_at: string
}

export interface WhoInviteContext {
  invite_id: string
  owner_name: string
  guest_name: string | null
  tone: WhoTone
  message: string
  expires_at: string
}
