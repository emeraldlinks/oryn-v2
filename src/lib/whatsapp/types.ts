export interface WhatsAppConfig {
  phoneNumberId: string;
  accessToken: string;
  businessPhoneNumber: string;
  verifyToken?: string;
  webhookSecret?: string;
}

export interface WhatsAppMessage {
  messaging_product: "whatsapp";
  to: string;
  type: "text" | "template" | "image" | "document" | "audio" | "video" | "interactive";
  text?: { body: string; preview_url?: boolean };
  template?: {
    name: string;
    language: { code: string };
    components?: WhatsAppTemplateComponent[];
  };
  image?: { link: string; caption?: string };
  document?: { link: string; filename?: string; caption?: string };
  audio?: { link: string };
  video?: { link: string; caption?: string };
  interactive?: WhatsAppInteractive;
}

export interface WhatsAppTemplateComponent {
  type: "header" | "body" | "footer";
  parameters: { type: "text"; text: string }[];
}

export interface WhatsAppInteractive {
  type: "button" | "list";
  body: { text: string };
  action: {
    buttons?: { type: "reply"; reply: { id: string; title: string } }[];
    sections?: { title: string; rows: { id: string; title: string; description?: string }[] }[];
  };
}

export interface WhatsAppWebhookPayload {
  object: "whatsapp_business_account";
  entry: {
    id: string;
    changes: {
      field: "messages";
      value: {
        messaging_product: "whatsapp";
        metadata: { display_phone_number: string; phone_number_id: string };
        contacts?: { profile: { name: string }; wa_id: string }[];
        messages?: {
          from: string;
          id: string;
          timestamp: string;
          type: "text" | "image" | "document" | "audio" | "video" | "button" | "interactive";
          text?: { body: string };
          image?: { id: string; mime_type: string };
          document?: { id: string; filename: string; mime_type: string };
          button?: { payload: string; text: string };
          interactive?: { button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string } };
        }[];
      };
    }[];
  }[];
}

export interface WhatsAppSendResult {
  messaging_product: "whatsapp";
  contacts: { input: string; wa_id: string }[];
  messages: { id: string }[];
}

export interface WhatsAppMediaResult {
  id: string;
  mime_type: string;
  sha256: string;
  file_size: number;
  url: string;
}
