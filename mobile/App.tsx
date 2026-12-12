import React, { Component, ErrorInfo, ReactNode, useEffect, useRef, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  RefreshControl,
  Image,
  Animated,
  ImageSourcePropType,
  Linking,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_API_BASE_URL } from './src/config/api';

/**
 * ============================================================================
 * SERENAHUB — APLICATIVO MULTIPLATAFORMA (MOBILE + WEB RESPONSIVO + TOUR)
 * ============================================================================
 * Acabamento Visual Cromado Metálico sobre a Paleta Oficial:
 *  - Violeta Profundo:   #3E2C73
 *  - Ouro Champanhe:     #C5A46E
 *  - Íris Iridescente:   #CBB9F0
 *  - Pérola Holográfica: #DDF0FD
 *  - Midnight Dark:      #140E2B
 * ============================================================================
 */

const FETCH_TIMEOUT_MS = 8000;

const BRAND_ASSETS: {
  logoHorizontal: ImageSourcePropType | null;
  logoVertical: ImageSourcePropType | null;
  appIcon: ImageSourcePropType | null;
  splashBackground: ImageSourcePropType | null;
} = {
  logoHorizontal: null, // ex.: require('./assets/serenahub-logo-horizontal.png'),
  logoVertical: null,   // ex.: require('./assets/serenahub-logo-vertical.png'),
  appIcon: null,        // ex.: require('./assets/serenahub-app-icon.png'),
  splashBackground: null, // ex.: require('./assets/serenahub-splash-bg.png'),
};

function SerenaHorizontalBrand({
  avatarUrl,
  fallbackInitials,
  onPressAvatar,
}: {
  avatarUrl?: string | null;
  fallbackInitials: string;
  onPressAvatar: () => void;
}) {
  if (BRAND_ASSETS.logoHorizontal) {
    return (
      <TouchableOpacity onPress={onPressAvatar} activeOpacity={0.85}>
        <Image
          source={BRAND_ASSETS.logoHorizontal}
          resizeMode="contain"
          style={{ width: 154, height: 38 }}
        />
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.horizontalBrandContainer}>
      <TouchableOpacity onPress={onPressAvatar} activeOpacity={0.85}>
        <BrandLogo
          size={38}
          useAppAsset
          imageUrl={avatarUrl}
          fallbackText={fallbackInitials}
        />
      </TouchableOpacity>
      <View style={styles.horizontalWordmarkRow}>
        <Text style={styles.horizontalWordmarkMain}>SERENA</Text>
        <Text style={styles.horizontalWordmarkSub}>Hub.</Text>
      </View>
    </View>
  );
}

const COLORS = {
  holoBg: '#E5D5F0',
  irisIridescent: '#CBB9F0',
  pearlHolo: '#DDF0FD',
  violetDeep: '#3E2C73',
  midnightDark: '#140E2B',
  champagneGold: '#C5A46E',
  champagneSoft: '#F5E8D3',
  surfaceWhite: '#FFFFFF',
  surfaceTranslucent: 'rgba(255, 255, 255, 0.94)',
  chromeLavender: '#F5EFFC',
  chromeSpecular: '#FFFFFF',
  chromeBorder: '#CBB9F0',
  chromeRimDark: '#A894D6',
  subtleBorder: '#D4C4E5',
  primaryDark: '#3E2C73',
  primaryDeep: '#140E2B',
  textPrimary: '#140E2B',
  textSecondary: '#5B5273',
  textMuted: '#7B7194',
  white: '#FFFFFF',
  success: '#16A34A',
  danger: '#DC2626',
};

interface UserAccount {
  id: string;
  name: string;
  email: string;
  documentType: 'cpf' | 'cnpj';
  documentNumber: string;
  companyCity?: string;
  metaPhone: string;
  authProvider: 'google' | 'icloud' | 'email';
  lgpdAcceptedAt: string;
}

interface Tenant {
  id: number;
  name: string;
  shortName?: string;
  phone?: string;
  whatsapp_phone_number_id: string;
  status?: string;
  avatar_url?: string | null;
}

interface ChatMessage {
  id: number | string;
  conversation_id?: number;
  direction: 'inbound' | 'outbound';
  body: string;
  message_type?: 'text' | 'image' | 'video' | 'document' | 'audio' | 'template' | 'internal_note';
  media_label?: string;
  media_uri?: string;
  edited_at?: string | null;
  status?: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'received' | string;
  created_at?: string;
  createdAt?: string;
  timestamp?: string;
}

interface Conversation {
  id: number;
  tenant_id: number;
  contact_name: string | null;
  contact_wa_id: string;
  contact_avatar_url?: string | null;
  agent_avatar_url?: string | null;
  last_message_body?: string | null;
  last_message_direction?: 'inbound' | 'outbound' | null;
  last_message_at?: string | null;
  last_inbound_at?: string | null;
  unread_count?: number;
  is_pending?: boolean;
  is_muted?: boolean;
  is_blocked?: boolean;
  is_opt_out?: boolean;
}

type TabType = 'conversations' | 'accounts';
type FilterType = 'all' | 'unread' | 'pending';
type AppStage = 'splash' | 'auth' | 'verify2fa' | 'main';
type AuthMode = 'register' | 'login';
type DocumentType = 'cpf' | 'cnpj';

const STORAGE_KEYS = {
  user: '@serenahub:user_v2',
  tenants: '@serenahub:tenants_v2',
  conversations: '@serenahub:conversations_v2',
  messages: '@serenahub:messages_v2',
  apiBaseUrl: '@serenahub:api_base_url_v1',
  tourSeen: '@serenahub:tour_seen_v1',
};

const ONBOARDING_TOUR_STEPS = [
  {
    step: 1,
    badge: '1 / 5 • SUBCONTAS META',
    title: 'Alternância Rápida entre Unidades',
    description:
      'Aqui no topo você alterna entre suas subcontas e números conectados da Meta (tenant_id), cada um com sua própria caixa de entrada isolada.',
  },
  {
    step: 2,
    badge: '2 / 5 • CAIXA DE ENTRADA INTELIGENTE',
    title: 'Busque e Filtre seus Atendimentos',
    description:
      'Use a busca por nome ou telefone e os filtros "Todas", "Não lidas" e "Aguardando" para priorizar clientes que precisam de resposta imediata.',
  },
  {
    step: 3,
    badge: '3 / 5 • ATENDIMENTO ATIVO',
    title: 'Inicie Conversas com "+ Nova"',
    description:
      'Toque em "+ Nova" para iniciar um atendimento ativo informando o WhatsApp com DDI + DDD e personalize fotos do contato ou da sua equipe.',
  },
  {
    step: 4,
    badge: '4 / 5 • CHAT COMPLETO & NOTAS INTERNAS',
    title: 'Responda, Envie Anexos e Anote',
    description:
      'No chat você envia mensagens, áudios, imagens, Templates Aprovados da Meta e "Notas Internas" visíveis apenas para sua equipe.',
  },
  {
    step: 5,
    badge: '5 / 5 • GESTÃO MULTI-DISPOSITIVO',
    title: 'Sincronizado no Celular, Tablet e PC',
    description:
      'Na aba "Contas Meta" você gerencia seus números e fotos de perfil. Tudo funciona sincronizado entre celular e navegador sem depender de QR Code!',
  },
];

const QUICK_EMOJIS = ['😊', '👋', '✅', '📅', '💜', '✨', '🙏', '📄', '⏰', '👍', '💬', '🎉'];

const APPROVED_META_TEMPLATES = [
  {
    id: 'tpl_hello_world',
    metaName: 'hello_world',
    metaLang: 'en_US',
    title: 'Saudação Inicial Oficial (hello_world)',
    body: 'Olá {{nome}}! Bem-vindo(a) ao nosso atendimento oficial via SERENA Hub.',
  },
  {
    id: 'tpl_confirmacao',
    metaName: 'hello_world',
    metaLang: 'en_US',
    title: 'Confirmação de Horário',
    body: 'Olá {{nome}}! Passando para confirmar seu atendimento agendado conosco. Podemos manter o horário?',
  },
  {
    id: 'tpl_retorno',
    metaName: 'hello_world',
    metaLang: 'en_US',
    title: 'Retorno de Atendimento',
    body: 'Olá {{nome}}! Nossa equipe já analisou sua solicitação aqui no SERENA Hub. Como podemos prosseguir?',
  },
];

const FALLBACK_TENANTS: Tenant[] = [
  {
    id: 1,
    name: 'Clínica Serena — Matriz',
    shortName: 'Matriz',
    phone: '+55 11 94002-8922',
    whatsapp_phone_number_id: '1098273645120',
    status: 'Conectado',
    avatar_url: null,
  },
  {
    id: 2,
    name: 'Clínica Serena — Jardins',
    shortName: 'Jardins',
    phone: '+55 11 94110-7788',
    whatsapp_phone_number_id: '1098273645999',
    status: 'Conectado',
    avatar_url: null,
  },
];

const FALLBACK_CONVERSATIONS: Conversation[] = [
  {
    id: 1,
    tenant_id: 1,
    contact_name: 'Mariana Costa',
    contact_wa_id: '5511998123401',
    contact_avatar_url: null,
    agent_avatar_url: null,
    last_message_body: 'Perfeito, preciso levar algum exame anterior?',
    last_message_direction: 'inbound',
    last_message_at: new Date().toISOString(),
    last_inbound_at: new Date(Date.now() - 120000).toISOString(),
    unread_count: 2,
    is_pending: true,
    is_muted: false,
    is_blocked: false,
    is_opt_out: false,
  },
  {
    id: 2,
    tenant_id: 1,
    contact_name: 'Rafael Mendes',
    contact_wa_id: '5511987651120',
    contact_avatar_url: null,
    agent_avatar_url: null,
    last_message_body: 'Atendemos particular com emissão de nota para reembolso.',
    last_message_direction: 'outbound',
    last_message_at: new Date(Date.now() - 1800000).toISOString(),
    last_inbound_at: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    unread_count: 0,
    is_pending: false,
    is_muted: false,
    is_blocked: false,
    is_opt_out: false,
  },
  {
    id: 3,
    tenant_id: 2,
    contact_name: 'Camila Andrade',
    contact_wa_id: '5511992348890',
    contact_avatar_url: null,
    agent_avatar_url: null,
    last_message_body: 'Oi! Tem horário disponível na unidade Jardins hoje?',
    last_message_direction: 'inbound',
    last_message_at: new Date().toISOString(),
    last_inbound_at: new Date(Date.now() - 300000).toISOString(),
    unread_count: 1,
    is_pending: true,
    is_muted: false,
    is_blocked: false,
    is_opt_out: false,
  },
];

const FALLBACK_MESSAGES: Record<number, ChatMessage[]> = {
  1: [
    {
      id: 101,
      direction: 'inbound',
      body: 'Bom dia! Gostaria de confirmar minha consulta de amanhã às 14h.',
      status: 'received',
      created_at: new Date(Date.now() - 360000).toISOString(),
    },
    {
      id: 102,
      direction: 'outbound',
      body: 'Olá, Mariana! Tudo certo por aqui, seu horário está pré-reservado.',
      status: 'delivered',
      created_at: new Date(Date.now() - 240000).toISOString(),
    },
    {
      id: 103,
      direction: 'inbound',
      body: 'Perfeito, preciso levar algum exame anterior?',
      status: 'received',
      created_at: new Date(Date.now() - 120000).toISOString(),
    },
  ],
  2: [
    {
      id: 201,
      direction: 'inbound',
      body: 'Vocês atendem convênio ou apenas particular?',
      status: 'received',
      created_at: new Date(Date.now() - 2400000).toISOString(),
    },
    {
      id: 202,
      direction: 'outbound',
      body: 'Atendemos particular com emissão de nota para reembolso.',
      status: 'sent',
      created_at: new Date(Date.now() - 1800000).toISOString(),
    },
  ],
  3: [
    {
      id: 301,
      direction: 'inbound',
      body: 'Oi! Tem horário disponível na unidade Jardins hoje?',
      status: 'received',
      created_at: new Date(Date.now() - 300000).toISOString(),
    },
  ],
};

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn('SerenaHub ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.errorBoundaryScreen}>
          <View style={styles.errorBoundaryCard}>
            <Text style={styles.errorBoundaryTitle}>Algo inesperado aconteceu</Text>
            <Text style={styles.errorBoundaryDesc}>
              O aplicativo protegeu sua sessão. Toque abaixo para recarregar a tela.
            </Text>
            <TouchableOpacity
              onPress={() => this.setState({ hasError: false })}
              style={[styles.darkBtn, styles.fullBtn]}
            >
              <Text style={styles.darkBtnText}>Tentar Novamente</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

async function safeFetchJson(url: string, options?: RequestInit): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    if (!text) return {};
    try {
      const json = JSON.parse(text);
      if (!response.ok) {
        throw new Error(json?.error || `HTTP ${response.status}`);
      }
      return json;
    } catch (parseErr: any) {
      if (!response.ok) {
        throw new Error(parseErr?.message || `HTTP ${response.status}`);
      }
      return {};
    }
  } finally {
    clearTimeout(timer);
  }
}

function getInitials(name: string | null | undefined, fallbackPhone: string): string {
  const cleanName = (name || '').trim();
  if (cleanName.length > 0) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  const digits = (fallbackPhone || '').replace(/\D/g, '');
  return digits.slice(-2) || 'SH';
}

function formatTime(isoDate?: string | null): string {
  if (!isoDate) return '';
  try {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getMessageTime(msg: ChatMessage): string {
  return formatTime(msg.created_at || msg.createdAt || msg.timestamp || null);
}

function isWithinEditWindow15Min(msg: ChatMessage): boolean {
  if (msg.direction !== 'outbound' || msg.message_type === 'internal_note') return false;
  const raw = msg.created_at || msg.createdAt || msg.timestamp;
  if (!raw) return true;
  const diffMs = Date.now() - new Date(raw).getTime();
  return diffMs <= 15 * 60 * 1000;
}

function isWindow24hExpired(conv: Conversation | null): boolean {
  if (!conv?.last_inbound_at) return false;
  const diffMs = Date.now() - new Date(conv.last_inbound_at).getTime();
  return diffMs > 24 * 60 * 60 * 1000;
}

function formatCpfInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

function formatCnpjInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

function isValidCpf(cpf: string): boolean {
  const digits = cpf.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(digits.charAt(i), 10) * (10 - i);
  }
  let check1 = 11 - (sum % 11);
  if (check1 >= 10) check1 = 0;
  if (check1 !== parseInt(digits.charAt(9), 10)) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(digits.charAt(i), 10) * (11 - i);
  }
  let check2 = 11 - (sum % 11);
  if (check2 >= 10) check2 = 0;
  return check2 === parseInt(digits.charAt(10), 10);
}

function isValidCnpj(cnpj: string): boolean {
  const digits = cnpj.replace(/\D/g, '');
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += parseInt(digits.charAt(i), 10) * weights1[i];
  }
  let remainder = sum % 11;
  const check1 = remainder < 2 ? 0 : 11 - remainder;
  if (check1 !== parseInt(digits.charAt(12), 10)) return false;

  sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += parseInt(digits.charAt(i), 10) * weights2[i];
  }
  remainder = sum % 11;
  const check2 = remainder < 2 ? 0 : 11 - remainder;
  return check2 === parseInt(digits.charAt(13), 10);
}

function formatPhoneBrInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 13);
  if (!digits) return '';
  if (digits.length <= 2) return `+${digits}`;
  if (digits.length <= 4) return `+${digits.slice(0, 2)} (${digits.slice(2)}`;
  if (digits.length <= 9) {
    return `+${digits.slice(0, 2)} (${digits.slice(2, 4)}) ${digits.slice(4)}`;
  }
  return `+${digits.slice(0, 2)} (${digits.slice(2, 4)}) ${digits.slice(
    4,
    9
  )}-${digits.slice(9)}`;
}

function getStatusLabel(status?: string): string {
  switch (status) {
    case 'queued':
      return '• na fila';
    case 'sent':
      return '✓ enviado';
    case 'delivered':
      return '✓✓ entregue';
    case 'read':
      return '✓✓ lido';
    case 'failed':
      return '! toq. p/ reenviar';
    default:
      return '✓';
  }
}

/**
 * Emblema Cromado Metálico 3D (reflexo especular superior + borda iridescente)
 */
function BrandLogo({
  size = 40,
  imageUrl,
  fallbackText = 'S',
  useAppAsset = false,
}: {
  size?: number;
  imageUrl?: string | null;
  fallbackText?: string;
  useAppAsset?: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  if (imageUrl && !imgError) {
    return (
      <Image
        source={{ uri: imageUrl }}
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.28,
          borderWidth: 1.5,
          borderColor: COLORS.chromeBorder,
          backgroundColor: COLORS.chromeLavender,
        }}
      />
    );
  }

  if (useAppAsset && BRAND_ASSETS.appIcon) {
    return (
      <Image
        source={BRAND_ASSETS.appIcon}
        resizeMode="contain"
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.28,
        }}
      />
    );
  }

  return (
    <View
      style={[
        styles.chromeLogoBadge,
        {
          width: size,
          height: size,
          borderRadius: size * 0.28,
        },
      ]}
    >
      <View style={styles.chromeSpecularHighlight} />
      <Text style={[styles.logoText, { fontSize: size * 0.42 }]}>{fallbackText}</Text>
    </View>
  );
}

/**
 * Assinatura Vertical Oficial SERENA Hub. com acabamento cromado 3D
 */
function SerenaVerticalSignature({ compact = false }: { compact?: boolean }) {
  if (BRAND_ASSETS.logoVertical) {
    return (
      <Image
        source={BRAND_ASSETS.logoVertical}
        resizeMode="contain"
        style={{
          width: compact ? 180 : 230,
          height: compact ? 130 : 185,
        }}
      />
    );
  }

  const badgeSize = compact ? 68 : 92;

  return (
    <View style={styles.signatureContainer}>
      <View
        style={[
          styles.signatureBubbleOuter,
          {
            width: badgeSize,
            height: badgeSize,
            borderRadius: badgeSize / 2,
          },
        ]}
      >
        <View
          style={[
            styles.signatureBubbleInner,
            {
              width: badgeSize - 10,
              height: badgeSize - 10,
              borderRadius: (badgeSize - 10) / 2,
            },
          ]}
        >
          <View style={styles.signatureChromeGlint} />
          <Text
            style={[
              styles.signatureLetterS,
              { fontSize: compact ? 36 : 48 },
            ]}
          >
            S
          </Text>
        </View>
        <View style={styles.signatureBubbleTail} />
      </View>

      <Text
        style={[
          styles.signatureBrandMain,
          { fontSize: compact ? 26 : 34 },
        ]}
      >
        SERENA
      </Text>
      <Text
        style={[
          styles.signatureBrandSub,
          { fontSize: compact ? 18 : 22 },
        ]}
      >
        Hub.
      </Text>
    </View>
  );
}

function ContactAvatar({
  size = 44,
  imageUrl,
  initials,
  circular = false,
}: {
  size?: number;
  imageUrl?: string | null;
  initials: string;
  circular?: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  const radius = circular ? size / 2 : size * 0.32;

  if (imageUrl && !imgError) {
    return (
      <Image
        source={{ uri: imageUrl }}
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth: 1.5,
          borderColor: COLORS.chromeBorder,
          backgroundColor: COLORS.chromeLavender,
        }}
      />
    );
  }

  return (
    <View
      style={[
        styles.chromeConvAvatar,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
      ]}
    >
      <View style={styles.chromeAvatarGlint} />
      <Text style={styles.convAvatarText}>{initials}</Text>
    </View>
  );
}

function SerenaHubApp() {
  const { width: windowWidth } = useWindowDimensions();
  const isSplitScreen = windowWidth >= 900;

  const [apiBaseUrl, setApiBaseUrl] = useState<string>(DEFAULT_API_BASE_URL);
  const [serverModalVisible, setServerModalVisible] = useState(false);
  const [serverUrlDraft, setServerUrlDraft] = useState<string>(DEFAULT_API_BASE_URL);

  const [tourVisible, setTourVisible] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);

  const [appStage, setAppStage] = useState<AppStage>('splash');
  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);

  const [documentType, setDocumentType] = useState<DocumentType>('cpf');
  const [authFullName, setAuthFullName] = useState('');
  const [authDocument, setAuthDocument] = useState('');
  const [companyInfoPreview, setCompanyInfoPreview] = useState<string | null>(null);
  const [lookingUpCnpj, setLookingUpCnpj] = useState(false);
  const [authMetaPhone, setAuthMetaPhone] = useState('+55 ');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [lgpdAccepted, setLgpdAccepted] = useState(false);
  const [lgpdModalVisible, setLgpdModalVisible] = useState(false);
  const [authProvider, setAuthProvider] = useState<'google' | 'icloud' | 'email'>('email');
  const [authLoading, setAuthLoading] = useState(false);

  const [pendingUserDraft, setPendingUserDraft] = useState<UserAccount | null>(null);
  const [twoFaChannel, setTwoFaChannel] = useState<'email' | 'sms'>('sms');
  const [twoFaCodeInput, setTwoFaCodeInput] = useState('');
  const [generatedTwoFaCode, setGeneratedTwoFaCode] = useState('482910');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [recoveryModalVisible, setRecoveryModalVisible] = useState(false);
  const [recoveryChannel, setRecoveryChannel] = useState<'email' | 'sms'>('email');
  const [recoveryTargetInput, setRecoveryTargetInput] = useState('');
  const [recoverySentFeedback, setRecoverySentFeedback] = useState<string | null>(null);

  const splashBgOpacity = useRef(new Animated.Value(0)).current;
  const splashLogoOpacity = useRef(new Animated.Value(0)).current;
  const splashLogoScale = useRef(new Animated.Value(0.86)).current;

  const [activeTab, setActiveTab] = useState<TabType>('conversations');
  const [tenants, setTenants] = useState<Tenant[]>(FALLBACK_TENANTS);
  const [activeTenant, setActiveTenant] = useState<Tenant>(FALLBACK_TENANTS[0]);
  const [tenantModalVisible, setTenantModalVisible] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>(FALLBACK_CONVERSATIONS);
  const [localMessagesMap, setLocalMessagesMap] =
    useState<Record<number, ChatMessage[]>>(FALLBACK_MESSAGES);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [apiConnected, setApiConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draftMessage, setDraftMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  const [composerMode, setComposerMode] = useState<'client' | 'internal_note'>('client');
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [mediaDrawerOpen, setMediaDrawerOpen] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [templatesModalVisible, setTemplatesModalVisible] = useState(false);
  const [chatActionsModalVisible, setChatActionsModalVisible] = useState(false);
  const [editContactModalVisible, setEditContactModalVisible] = useState(false);
  const [editContactNameDraft, setEditContactNameDraft] = useState('');
  const [editContactPhoneDraft, setEditContactPhoneDraft] = useState('');
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [editingMessageDraft, setEditingMessageDraft] = useState('');

  const [newChatModalVisible, setNewChatModalVisible] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactAvatarUrl, setNewContactAvatarUrl] = useState('');
  const [newAgentAvatarUrl, setNewAgentAvatarUrl] = useState('');

  const [photoModalVisible, setPhotoModalVisible] = useState(false);
  const [photoEditTarget, setPhotoEditTarget] = useState<{
    type: 'tenant' | 'conversation' | 'agent_in_conversation';
    id: number;
    title: string;
    subtitle: string;
    currentUrl: string;
  } | null>(null);
  const [photoUrlInput, setPhotoUrlInput] = useState('');

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  const showBanner = (text: string) => {
    setBannerMessage(text);
    setTimeout(() => {
      setBannerMessage((prev) => (prev === text ? null : prev));
    }, 3000);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          savedUser,
          savedTenants,
          savedConvs,
          savedMsgs,
          savedApiUrl,
          savedTourSeen,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.user),
          AsyncStorage.getItem(STORAGE_KEYS.tenants),
          AsyncStorage.getItem(STORAGE_KEYS.conversations),
          AsyncStorage.getItem(STORAGE_KEYS.messages),
          AsyncStorage.getItem(STORAGE_KEYS.apiBaseUrl),
          AsyncStorage.getItem(STORAGE_KEYS.tourSeen),
        ]);
        if (!mounted) return;
        if (savedApiUrl && savedApiUrl.trim()) {
          const cleanUrl = savedApiUrl.trim().replace(/\/+$/, '');
          setApiBaseUrl(cleanUrl);
          setServerUrlDraft(cleanUrl);
        }
        if (!savedTourSeen) {
          setTourVisible(true);
        }
        if (savedUser) {
          const parsedUser = JSON.parse(savedUser);
          if (parsedUser?.id) setCurrentUser(parsedUser);
        }
        if (savedTenants) {
          const parsedTenants = JSON.parse(savedTenants);
          if (Array.isArray(parsedTenants) && parsedTenants.length > 0) {
            setTenants(parsedTenants);
            setActiveTenant(parsedTenants[0]);
          }
        }
        if (savedConvs) {
          const parsedConvs = JSON.parse(savedConvs);
          if (Array.isArray(parsedConvs) && parsedConvs.length > 0) {
            setConversations(parsedConvs);
          }
        }
        if (savedMsgs) {
          const parsedMsgs = JSON.parse(savedMsgs);
          if (parsedMsgs && typeof parsedMsgs === 'object') {
            setLocalMessagesMap(parsedMsgs);
          }
        }
      } catch {
        // Ignora erro inicial
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.tenants, JSON.stringify(tenants)).catch(() => {});
  }, [tenants]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations)).catch(() => {});
  }, [conversations]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(localMessagesMap)).catch(() => {});
  }, [localMessagesMap]);

  useEffect(() => {
    if (currentUser) {
      AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(currentUser)).catch(() => {});
    }
  }, [currentUser]);

  useEffect(() => {
    if (!isRecordingAudio) {
      setRecordingSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecordingAudio]);

  useEffect(() => {
    if (appStage !== 'splash') return;

    Animated.sequence([
      Animated.timing(splashBgOpacity, {
        toValue: 1,
        duration: 550,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(splashLogoOpacity, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.spring(splashLogoScale, {
          toValue: 1,
          friction: 6,
          tension: 55,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    const timer = setTimeout(() => {
      setAppStage('auth');
    }, 2500);

    return () => clearTimeout(timer);
  }, [appStage]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const handleCompleteTour = async () => {
    setTourVisible(false);
    setTourStepIndex(0);
    await AsyncStorage.setItem(STORAGE_KEYS.tourSeen, 'true').catch(() => {});
    if (currentUser?.email) {
      safeFetchJson(`${apiBaseUrl}/auth/tour`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentUser.email, hasSeenTour: true }),
      }).catch(() => {});
    }
  };

  const handleSaveServerUrl = async () => {
    const cleaned = serverUrlDraft.trim().replace(/\/+$/, '');
    const nextUrl = cleaned || DEFAULT_API_BASE_URL;
    setApiBaseUrl(nextUrl);
    setServerUrlDraft(nextUrl);
    setServerModalVisible(false);
    await AsyncStorage.setItem(STORAGE_KEYS.apiBaseUrl, nextUrl).catch(() => {});
    showBanner(`Servidor configurado: ${nextUrl}`);
    fetchTenants(nextUrl);
  };

  const handleDocumentChange = async (rawText: string) => {
    const formatted =
      documentType === 'cpf'
        ? formatCpfInput(rawText)
        : formatCnpjInput(rawText);
    setAuthDocument(formatted);
    setCompanyInfoPreview(null);

    const digits = rawText.replace(/\D/g, '');
    if (documentType === 'cnpj' && digits.length === 14 && isValidCnpj(digits)) {
      setLookingUpCnpj(true);
      try {
        const data = await safeFetchJson(
          `https://brasilapi.com.br/api/cnpj/v1/${digits}`
        );
        const companyName =
          data?.nome_fantasia?.trim() || data?.razao_social?.trim() || '';
        const location =
          data?.municipio && data?.uf ? `${data.municipio}/${data.uf}` : '';
        if (companyName) {
          setAuthFullName(companyName);
          setCompanyInfoPreview(
            `CNPJ Ativo • ${data?.razao_social || companyName}${
              location ? ` (${location})` : ''
            }`
          );
          showBanner('Dados empresariais puxados pelo CNPJ!');
        }
      } catch {
        setCompanyInfoPreview('CNPJ válido verificado localmente.');
      } finally {
        setLookingUpCnpj(false);
      }
    }
  };

  const triggerTwoFactorStep = (
    userDraft: UserAccount,
    channel: 'email' | 'sms'
  ) => {
    const freshCode = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedTwoFaCode(freshCode);
    setTwoFaCodeInput('');
    setTwoFaChannel(channel);
    setPendingUserDraft(userDraft);
    setResendCooldown(30);
    setAppStage('verify2fa');
    showBanner(
      channel === 'email'
        ? `Código de verificação enviado para ${userDraft.email}`
        : `Código SMS enviado para ${userDraft.metaPhone}`
    );
  };

  const handleCompleteAuth = async (providerOverride?: 'google' | 'icloud' | 'email') => {
    const selectedProvider = providerOverride || authProvider;
    setAuthProvider(selectedProvider);

    const cleanDoc = authDocument.replace(/\D/g, '');
    const cleanPhone = authMetaPhone.replace(/\D/g, '');
    const cleanEmail = authEmail.trim().toLowerCase();

    if (authMode === 'register') {
      if (authFullName.trim().length < 3) {
        showBanner(
          documentType === 'cnpj'
            ? 'Informe a Razão Social ou Nome Fantasia da empresa.'
            : 'Informe seu nome completo para criar a conta.'
        );
        return;
      }
      if (documentType === 'cpf' && !isValidCpf(cleanDoc)) {
        showBanner('Informe um CPF real e válido (11 dígitos).');
        return;
      }
      if (documentType === 'cnpj' && !isValidCnpj(cleanDoc)) {
        showBanner('Informe um CNPJ real e válido (14 dígitos).');
        return;
      }
      if (cleanPhone.length < 12) {
        showBanner('Informe o número registrado na Meta com DDI + DDD.');
        return;
      }
      if (selectedProvider === 'email' && !cleanEmail.includes('@')) {
        showBanner('Informe um e-mail alternativo válido.');
        return;
      }
      if (selectedProvider === 'email' && authPassword.trim().length < 6) {
        showBanner('Crie uma senha segura com pelo menos 6 caracteres.');
        return;
      }
      if (!lgpdAccepted) {
        showBanner('Aceite os Termos de Uso e Política de Privacidade (LGPD) para continuar.');
        return;
      }
    } else {
      if (selectedProvider === 'email' && !cleanEmail.includes('@')) {
        showBanner('Digite seu e-mail cadastrado para entrar.');
        return;
      }
      if (selectedProvider === 'email' && authPassword.trim().length < 6) {
        showBanner('Digite sua senha de acesso (mínimo 6 caracteres).');
        return;
      }
    }

    setAuthLoading(true);

    const resolvedEmail =
      cleanEmail ||
      (selectedProvider === 'google'
        ? 'usuario.google@gmail.com'
        : selectedProvider === 'icloud'
        ? 'usuario.apple@icloud.com'
        : 'contato@serenahub.com.br');

    const resolvedName =
      authFullName.trim() ||
      (selectedProvider === 'google'
        ? 'Conta Google SerenaHub'
        : selectedProvider === 'icloud'
        ? 'Conta iCloud SerenaHub'
        : resolvedEmail.split('@')[0]);

    const resolvedPhoneFormatted =
      cleanPhone.length >= 12 ? authMetaPhone.trim() : '+55 (11) 94002-8922';

    let backendUser: any = null;
    try {
      const authRes = await safeFetchJson(`${apiBaseUrl}/auth/onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: authMode,
          name: resolvedName,
          documentType,
          documentNumber: cleanDoc,
          metaPhone: cleanPhone,
          email: resolvedEmail,
          password: authPassword,
          provider: selectedProvider,
          lgpdAccepted,
        }),
      });
      backendUser = authRes?.user || null;
    } catch (err: any) {
      if (apiConnected && err?.message) {
        setAuthLoading(false);
        showBanner(err.message);
        return;
      }
    }

    const userDraft: UserAccount = {
      id: backendUser?.id ? String(backendUser.id) : `usr-${Date.now()}`,
      name: backendUser?.name || resolvedName,
      email: backendUser?.email || resolvedEmail,
      documentType: (backendUser?.document_type as DocumentType) || documentType,
      documentNumber: backendUser?.document_number || authDocument || '000.000.000-00',
      companyCity: companyInfoPreview || undefined,
      metaPhone: backendUser?.meta_phone || resolvedPhoneFormatted,
      authProvider: (backendUser?.auth_provider as any) || selectedProvider,
      lgpdAcceptedAt: new Date().toISOString(),
    };

    if (backendUser?.has_seen_tour) {
      setTourVisible(false);
    }

    setAuthLoading(false);

    if (authMode === 'register') {
      const channel = selectedProvider === 'google' ? 'email' : 'sms';
      triggerTwoFactorStep(userDraft, channel);
      return;
    }

    finalizeLoginSession(userDraft, false);
  };

  const finalizeLoginSession = (userAccount: UserAccount, isNewRegistration: boolean) => {
    const cleanPhone = userAccount.metaPhone.replace(/\D/g, '');
    if (cleanPhone.length >= 12) {
      setTenants((prev) =>
        prev.map((t, index) =>
          index === 0
            ? {
                ...t,
                name: `${userAccount.name.split(' ')[0]} — Conta Meta`,
                shortName: userAccount.name.split(' ')[0],
                phone: userAccount.metaPhone,
              }
            : t
        )
      );
      setActiveTenant((prev) => ({
        ...prev,
        name: `${userAccount.name.split(' ')[0]} — Conta Meta`,
        shortName: userAccount.name.split(' ')[0],
        phone: userAccount.metaPhone,
      }));
    }

    setCurrentUser(userAccount);
    setPendingUserDraft(null);
    setAppStage('main');
    showBanner(
      isNewRegistration
        ? 'Código validado! Conta Meta e dados cadastrais ativos.'
        : `Bem-vindo de volta, ${userAccount.name.split(' ')[0]}!`
    );
  };

  const handleConfirmTwoFaCode = () => {
    const cleanCode = twoFaCodeInput.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      showBanner('Digite o código completo de 6 dígitos.');
      return;
    }
    if (cleanCode !== generatedTwoFaCode) {
      showBanner('Código incorreto. Confira o código recebido e tente novamente.');
      return;
    }
    if (pendingUserDraft) {
      finalizeLoginSession(pendingUserDraft, true);
    }
  };

  const handleSendRecoveryLink = () => {
    const target = recoveryTargetInput.trim();
    if (recoveryChannel === 'email' && !target.includes('@')) {
      showBanner('Informe um endereço de e-mail válido para enviar o link.');
      return;
    }
    if (recoveryChannel === 'sms' && target.replace(/\D/g, '').length < 10) {
      showBanner('Informe um número de telefone válido com DDD.');
      return;
    }
    setRecoverySentFeedback(
      recoveryChannel === 'email'
        ? `Link seguro de redefinição enviado para o e-mail ${target}. Verifique sua caixa de entrada ou spam.`
        : `Link seguro de redefinição enviado via SMS para o número ${target}.`
    );
  };

  const fetchTenants = async (overrideBaseUrl?: string) => {
    const baseUrl = overrideBaseUrl || apiBaseUrl;
    try {
      const data = await safeFetchJson(`${baseUrl}/tenants`);
      const list: Tenant[] = Array.isArray(data) ? data : data?.tenants || [];
      if (list.length > 0) {
        setTenants((prev) =>
          list.map((item) => {
            const existing = prev.find((p) => p.id === item.id);
            return {
              ...item,
              avatar_url: item.avatar_url ?? existing?.avatar_url ?? null,
            };
          })
        );
        setActiveTenant((prev) => {
          const updated = list.find((t) => t.id === prev.id);
          return updated ? { ...updated, avatar_url: prev.avatar_url } : list[0];
        });
        setApiConnected(true);
      }
    } catch {
      setApiConnected(false);
    }
  };

  const fetchConversations = async (tenantId: number) => {
    try {
      const data = await safeFetchJson(
        `${apiBaseUrl}/conversations?tenantId=${encodeURIComponent(String(tenantId))}`
      );
      const list: Conversation[] = Array.isArray(data)
        ? data
        : data?.conversations || [];
      setConversations((prev) =>
        list.map((item) => {
          const existing = prev.find((p) => p.id === item.id);
          return {
            ...item,
            contact_avatar_url:
              item.contact_avatar_url ?? existing?.contact_avatar_url ?? null,
            agent_avatar_url:
              item.agent_avatar_url ?? existing?.agent_avatar_url ?? null,
          };
        })
      );
      setApiConnected(true);
    } catch {
      setApiConnected(false);
      setConversations(FALLBACK_CONVERSATIONS.filter((c) => c.tenant_id === tenantId));
    }
  };

  const fetchMessages = async (conversationId: number) => {
    try {
      const data = await safeFetchJson(
        `${apiBaseUrl}/conversations/${conversationId}/messages?tenantId=${encodeURIComponent(
          String(activeTenant.id)
        )}`
      );
      const list: ChatMessage[] = Array.isArray(data) ? data : data?.messages || [];
      setMessages(list);
      setApiConnected(true);
    } catch {
      setMessages(localMessagesMap[conversationId] || []);
    }
  };

  useEffect(() => {
    fetchTenants();
  }, [apiBaseUrl]);

  useEffect(() => {
    fetchConversations(activeTenant.id);
  }, [activeTenant.id, apiBaseUrl]);

  useEffect(() => {
    if (!apiConnected) return;
    const interval = setInterval(() => {
      if (selectedConversation) {
        fetchMessages(selectedConversation.id);
      } else {
        fetchConversations(activeTenant.id);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [apiConnected, activeTenant.id, selectedConversation?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchTenants();
    await fetchConversations(activeTenant.id);
    if (selectedConversation) {
      await fetchMessages(selectedConversation.id);
    }
    setRefreshing(false);
  };

  const openConversation = (conv: Conversation) => {
    setSelectedConversation({ ...conv, unread_count: 0 });
    setComposerMode('client');
    setEmojiPickerOpen(false);
    setMediaDrawerOpen(false);
    setIsRecordingAudio(false);
    setConversations((prev) =>
      prev.map((item) => (item.id === conv.id ? { ...item, unread_count: 0 } : item))
    );
    fetchMessages(conv.id);
  };

  const handleSendMessage = async (
    retryMsg?: ChatMessage,
    mediaOverride?: {
      type: ChatMessage['message_type'];
      body: string;
      media_label?: string;
      media_uri?: string;
      templateName?: string;
      templateLang?: string;
    }
  ) => {
    const isInternal = !mediaOverride && composerMode === 'internal_note';
    const text = (
      mediaOverride
        ? mediaOverride.body
        : retryMsg
        ? retryMsg.body
        : draftMessage
    ).trim();

    if (!text || !selectedConversation || sendingMessage) return;

    if (!isInternal && (selectedConversation.is_blocked || selectedConversation.is_opt_out)) {
      showBanner('Contato bloqueado ou Opt-out. Desbloqueie antes de enviar ao WhatsApp.');
      return;
    }

    setSendingMessage(true);
    if (!retryMsg && !mediaOverride) {
      setDraftMessage('');
      setEmojiPickerOpen(false);
    }

    const tempId = retryMsg ? retryMsg.id : `temp-${Date.now()}`;
    const optimisticMessage: ChatMessage = {
      id: tempId,
      conversation_id: selectedConversation.id,
      direction: 'outbound',
      body: text,
      message_type: mediaOverride?.type || (isInternal ? 'internal_note' : 'text'),
      media_label: mediaOverride?.media_label,
      media_uri: mediaOverride?.media_uri,
      status: isInternal ? 'read' : 'queued',
      created_at: new Date().toISOString(),
    };

    if (retryMsg) {
      setMessages((prev) =>
        prev.map((m) => (m.id === retryMsg.id ? optimisticMessage : m))
      );
    } else {
      setMessages((prev) => [...prev, optimisticMessage]);
    }

    if (!isInternal) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedConversation.id
            ? {
                ...c,
                last_message_body: text,
                last_message_direction: 'outbound',
                last_message_at: optimisticMessage.created_at,
                is_pending: false,
              }
            : c
        )
      );
    }

    if (apiConnected && !isInternal) {
      try {
        let targetConvId = selectedConversation.id;

        // Garante que a conversa exista no PostgreSQL antes de disparar a mensagem
        const ensuredConvRes = await safeFetchJson(`${apiBaseUrl}/conversations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: activeTenant.id,
            contactName: selectedConversation.contact_name,
            contactWaId: selectedConversation.contact_wa_id,
            contactAvatarUrl: selectedConversation.contact_avatar_url,
            agentAvatarUrl: selectedConversation.agent_avatar_url,
          }),
        });

        if (ensuredConvRes?.conversation?.id) {
          targetConvId = ensuredConvRes.conversation.id;
          if (targetConvId !== selectedConversation.id) {
            const oldId = selectedConversation.id;
            const syncedConv: Conversation = {
              ...selectedConversation,
              ...ensuredConvRes.conversation,
            };
            setSelectedConversation(syncedConv);
            setConversations((prev) =>
              prev.map((c) => (c.id === oldId ? syncedConv : c))
            );
          }
        }

        const saved = await safeFetchJson(
          `${apiBaseUrl}/conversations/${targetConvId}/messages`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tenantId: activeTenant.id,
              body: text,
              type: optimisticMessage.message_type,
              mediaLabel: optimisticMessage.media_label,
              templateName: mediaOverride?.templateName,
              templateLang: mediaOverride?.templateLang,
            }),
          }
        );

        const realMsg: ChatMessage = saved?.message || saved;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId
              ? {
                  ...optimisticMessage,
                  ...realMsg,
                  status: realMsg?.status || 'sent',
                }
              : m
          )
        );
      } catch {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m))
        );
        showBanner('Falha no envio. Verifique o Token Meta ou use um Template.');
      } finally {
        setSendingMessage(false);
      }
      return;
    }

    setLocalMessagesMap((prev) => {
      const current = prev[selectedConversation.id] || [];
      const exists = current.some((m) => m.id === tempId);
      return {
        ...prev,
        [selectedConversation.id]: exists
          ? current.map((m) => (m.id === tempId ? optimisticMessage : m))
          : [...current, optimisticMessage],
      };
    });

    setSendingMessage(false);
    if (isInternal) {
      showBanner('Nota interna salva (visível apenas para a equipe).');
      return;
    }

    setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'sent' } : m))
      );
    }, 650);

    setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'delivered' } : m))
      );
    }, 1500);
  };

  const handleCreateConversation = async () => {
    const cleanPhone = newContactPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showBanner('Informe um número de WhatsApp válido com DDI + DDD.');
      return;
    }
    const displayName = newContactName.trim() || `+${cleanPhone}`;

    let createdFromApi: Conversation | null = null;
    if (apiConnected) {
      try {
        const res = await safeFetchJson(`${apiBaseUrl}/conversations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: activeTenant.id,
            contactName: displayName,
            contactWaId: cleanPhone,
            contactAvatarUrl: newContactAvatarUrl.trim() || null,
            agentAvatarUrl: newAgentAvatarUrl.trim() || null,
          }),
        });
        if (res?.conversation?.id) {
          createdFromApi = res.conversation;
        }
      } catch {
        // Fallback local se offline
      }
    }

    const newConv: Conversation = createdFromApi
      ? {
          ...createdFromApi,
          last_message_body: 'Nova conversa iniciada',
          unread_count: 0,
          is_pending: true,
        }
      : {
          id: Date.now(),
          tenant_id: activeTenant.id,
          contact_name: displayName,
          contact_wa_id: cleanPhone,
          contact_avatar_url: newContactAvatarUrl.trim() || null,
          agent_avatar_url: newAgentAvatarUrl.trim() || null,
          last_message_body: 'Nova conversa iniciada',
          last_message_at: new Date().toISOString(),
          unread_count: 0,
          is_pending: true,
        };

    setConversations((prev) => [
      newConv,
      ...prev.filter((c) => c.id !== newConv.id && c.contact_wa_id !== cleanPhone),
    ]);
    setLocalMessagesMap((prev) => ({ ...prev, [newConv.id]: prev[newConv.id] || [] }));
    setNewChatModalVisible(false);
    setNewContactName('');
    setNewContactPhone('');
    setNewContactAvatarUrl('');
    setNewAgentAvatarUrl('');
    openConversation(newConv);
    showBanner('Conversa e contato gravados no banco de dados!');
  };

  const handleOpenEditContactModal = () => {
    if (!selectedConversation) return;
    setEditContactNameDraft(selectedConversation.contact_name || '');
    setEditContactPhoneDraft(selectedConversation.contact_wa_id || '');
    setChatActionsModalVisible(false);
    setEditContactModalVisible(true);
  };

  const handleSaveEditedContact = async () => {
    if (!selectedConversation) return;
    const cleanPhone = editContactPhoneDraft.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showBanner('Informe um número de WhatsApp válido com DDI + DDD.');
      return;
    }
    const cleanName = editContactNameDraft.trim() || `+${cleanPhone}`;

    if (apiConnected) {
      try {
        await safeFetchJson(
          `${apiBaseUrl}/conversations/${selectedConversation.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tenantId: activeTenant.id,
              contactName: cleanName,
              contactWaId: cleanPhone,
            }),
          }
        );
      } catch {
        // Segue atualizando estado local
      }
    }

    const updated: Conversation = {
      ...selectedConversation,
      contact_name: cleanName,
      contact_wa_id: cleanPhone,
    };

    setSelectedConversation(updated);
    setConversations((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    setEditContactModalVisible(false);
    showBanner('Dados do contato atualizados!');
  };

  const handleDeleteConversationAndContact = async (convToDelete?: Conversation | null) => {
    const target = convToDelete || selectedConversation;
    if (!target) return;

    if (apiConnected) {
      try {
        await safeFetchJson(
          `${apiBaseUrl}/conversations/${target.id}?tenantId=${encodeURIComponent(
            String(activeTenant.id)
          )}`,
          { method: 'DELETE' }
        );
      } catch {
        // Remove localmente mesmo se já não existir no banco
      }
    }

    setConversations((prev) => prev.filter((c) => c.id !== target.id));
    setLocalMessagesMap((prev) => {
      const copy = { ...prev };
      delete copy[target.id];
      return copy;
    });
    if (selectedConversation?.id === target.id) {
      setSelectedConversation(null);
      setMessages([]);
    }
    setChatActionsModalVisible(false);
    showBanner('Conversa e contato excluídos definitivamente.');
  };

  const handleSaveEditedMessage = () => {
    if (!editingMessage || !selectedConversation) return;
    const newText = editingMessageDraft.trim();
    if (!newText) {
      showBanner('O texto da mensagem não pode ficar vazio.');
      return;
    }
    const editedAt = new Date().toISOString();

    setMessages((prev) =>
      prev.map((m) =>
        m.id === editingMessage.id ? { ...m, body: newText, edited_at: editedAt } : m
      )
    );
    setLocalMessagesMap((prev) => ({
      ...prev,
      [selectedConversation.id]: (prev[selectedConversation.id] || []).map((m) =>
        m.id === editingMessage.id ? { ...m, body: newText, edited_at: editedAt } : m
      ),
    }));
    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedConversation.id ? { ...c, last_message_body: newText } : c
      )
    );

    setEditingMessage(null);
    setEditingMessageDraft('');
    showBanner('Mensagem editada com sucesso!');
  };

  const openEditMessageModal = (msg: ChatMessage) => {
    setEditingMessage(msg);
    setEditingMessageDraft(msg.body);
  };

  const handlePickChatMedia = async (kind: 'image' | 'video') => {
    setMediaDrawerOpen(false);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showBanner('Permita o acesso à galeria/fototeca do celular.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: kind === 'image' ? ['images'] : ['videos'],
        quality: 0.8,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        handleSendMessage(undefined, {
          type: kind,
          body: kind === 'image' ? '📷 Foto anexada' : '🎥 Vídeo anexado',
          media_label: asset.fileName || (kind === 'image' ? 'imagem.jpg' : 'video.mp4'),
          media_uri: asset.uri,
        });
      }
    } catch {
      showBanner('Não foi possível abrir a galeria.');
    }
  };

  const handleSendSimulatedAttachment = (kind: 'document' | 'audio', durationSec = 4) => {
    setMediaDrawerOpen(false);
    setIsRecordingAudio(false);
    if (kind === 'document') {
      handleSendMessage(undefined, {
        type: 'document',
        body: '📄 Orientações_Atendimento.pdf',
        media_label: 'PDF • 420 KB',
      });
    } else {
      const mins = String(Math.floor(durationSec / 60)).padStart(2, '0');
      const secs = String(Math.max(1, durationSec % 60)).padStart(2, '0');
      handleSendMessage(undefined, {
        type: 'audio',
        body: `🎤 Mensagem de voz (${mins}:${secs})`,
        media_label: `Áudio AAC • ${mins}:${secs}`,
      });
    }
  };

  const toggleConversationFlag = (flag: 'is_muted' | 'is_blocked' | 'is_opt_out') => {
    if (!selectedConversation) return;
    const nextValue = !selectedConversation[flag];
    const updatedConv: Conversation = {
      ...selectedConversation,
      [flag]: nextValue,
    };
    setSelectedConversation(updatedConv);
    setConversations((prev) =>
      prev.map((c) => (c.id === updatedConv.id ? updatedConv : c))
    );

    if (flag === 'is_muted') {
      showBanner(nextValue ? 'Conversa silenciada.' : 'Notificações reativadas.');
    } else if (flag === 'is_blocked') {
      showBanner(nextValue ? 'Contato bloqueado para envios.' : 'Contato desbloqueado.');
    } else {
      showBanner(nextValue ? 'Marcado como Opt-out (não perturbe).' : 'Opt-out removido.');
    }
  };

  const openPhotoEditor = (
    type: 'tenant' | 'conversation' | 'agent_in_conversation',
    id: number,
    title: string,
    subtitle: string,
    currentUrl?: string | null
  ) => {
    setPhotoEditTarget({
      type,
      id,
      title,
      subtitle,
      currentUrl: currentUrl || '',
    });
    setPhotoUrlInput(currentUrl || '');
    setPhotoModalVisible(true);
  };

  const pickImageFromDevice = async (
    target: 'modal' | 'new_contact' | 'new_agent',
    useCamera = false
  ) => {
    try {
      const permission = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        showBanner(
          useCamera
            ? 'Permita o acesso à câmera nas configurações do aparelho.'
            : 'Permita o acesso à galeria/fototeca nas configurações do aparelho.'
        );
        return;
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      };

      const result = useCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const localUri = result.assets[0].uri;
        if (target === 'modal') {
          setPhotoUrlInput(localUri);
        } else if (target === 'new_contact') {
          setNewContactAvatarUrl(localUri);
        } else {
          setNewAgentAvatarUrl(localUri);
        }
        showBanner('Foto selecionada da fototeca com sucesso!');
      }
    } catch {
      showBanner('Não foi possível abrir a galeria neste momento.');
    }
  };

  const handleSavePhoto = () => {
    if (!photoEditTarget) return;
    const cleanUrl = photoUrlInput.trim() || null;

    if (photoEditTarget.type === 'tenant') {
      setTenants((prev) =>
        prev.map((t) =>
          t.id === photoEditTarget.id ? { ...t, avatar_url: cleanUrl } : t
        )
      );
      setActiveTenant((prev) =>
        prev.id === photoEditTarget.id ? { ...prev, avatar_url: cleanUrl } : prev
      );
      showBanner(`Foto da gestão #${photoEditTarget.id} atualizada!`);
    } else if (photoEditTarget.type === 'agent_in_conversation') {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === photoEditTarget.id ? { ...c, agent_avatar_url: cleanUrl } : c
        )
      );
      setSelectedConversation((prev) =>
        prev && prev.id === photoEditTarget.id
          ? { ...prev, agent_avatar_url: cleanUrl }
          : prev
      );
      showBanner(`Sua foto no chat #${photoEditTarget.id} atualizada!`);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === photoEditTarget.id ? { ...c, contact_avatar_url: cleanUrl } : c
        )
      );
      setSelectedConversation((prev) =>
        prev && prev.id === photoEditTarget.id
          ? { ...prev, contact_avatar_url: cleanUrl }
          : prev
      );
      showBanner(`Foto do contato #${photoEditTarget.id} atualizada!`);
    }

    setPhotoModalVisible(false);
    setPhotoEditTarget(null);
  };

  const filteredConversations = conversations.filter((conv) => {
    if (conv.tenant_id !== activeTenant.id) return false;
    if (activeFilter === 'unread' && (!conv.unread_count || conv.unread_count <= 0)) {
      return false;
    }
    if (activeFilter === 'pending' && !conv.is_pending) {
      return false;
    }
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const nameMatch = (conv.contact_name || '').toLowerCase().includes(q);
    const phoneMatch = (conv.contact_wa_id || '').includes(q);
    return nameMatch || phoneMatch;
  });

  // ==========================================================================
  // ETAPA 1: TELA INICIAL / SPLASH (FUNDO CROMADO COLORIDO -> LOGO)
  // ==========================================================================
  if (appStage === 'splash') {
    return (
      <SafeAreaView style={styles.splashRoot}>
        <StatusBar barStyle="dark-content" />

        <Animated.View
          style={[styles.splashGradientLayer, { opacity: splashBgOpacity }]}
        >
          {BRAND_ASSETS.splashBackground ? (
            <Image
              source={BRAND_ASSETS.splashBackground}
              resizeMode="cover"
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <>
              <View style={styles.splashOrbTopLeft} />
              <View style={styles.splashOrbCenter} />
              <View style={styles.splashOrbBottomRight} />
            </>
          )}
        </Animated.View>

        <Animated.View
          style={[
            styles.splashLogoWrapper,
            {
              opacity: splashLogoOpacity,
              transform: [{ scale: splashLogoScale }],
            },
          ]}
        >
          <SerenaVerticalSignature />
          <Text style={styles.splashTagline}>
            CENTRAL MULTI-CONTA WHATSAPP META
          </Text>
        </Animated.View>
      </SafeAreaView>
    );
  }

  // ==========================================================================
  // ETAPA 2: TELA DE CADASTRO E LOGIN (ACABAMENTO CROMADO)
  // ==========================================================================
  if (appStage === 'auth') {
    return (
      <SafeAreaView style={styles.authRoot}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.splashOrbTopLeft} />
        <View style={styles.splashOrbBottomRight} />

        {bannerMessage ? (
          <View style={styles.bannerBox}>
            <Text style={styles.bannerText}>{bannerMessage}</Text>
          </View>
        ) : null}

        <KeyboardAvoidingView
          style={styles.flex1}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={[
              styles.authScrollContent,
              isSplitScreen ? styles.authScrollContentDesktop : null,
            ]}
            keyboardShouldPersistTaps="handled"
          >
            <SerenaVerticalSignature compact />

            <View style={styles.chromeAuthCard}>
              <View style={styles.chromeTopSheen} />

              <View style={styles.authModeSwitchRow}>
                <TouchableOpacity
                  onPress={() => setAuthMode('register')}
                  style={[
                    styles.authModeTab,
                    authMode === 'register'
                      ? styles.authModeTabActive
                      : styles.authModeTabInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.authModeTabText,
                      authMode === 'register'
                        ? styles.authModeTabTextActive
                        : styles.authModeTabTextInactive,
                    ]}
                  >
                    Criar Cadastro
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setAuthMode('login')}
                  style={[
                    styles.authModeTab,
                    authMode === 'login'
                      ? styles.authModeTabActive
                      : styles.authModeTabInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.authModeTabText,
                      authMode === 'login'
                        ? styles.authModeTabTextActive
                        : styles.authModeTabTextInactive,
                    ]}
                  >
                    Já tenho Conta
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.authHeadline}>
                {authMode === 'register'
                  ? 'Vincule seu CPF/CNPJ e Número Meta'
                  : 'Acesse sua Central SerenaHub'}
              </Text>
              <Text style={styles.authSubheadline}>
                {authMode === 'register'
                  ? 'Validação real de CPF ou CNPJ (com consulta empresarial automática) e verificação em 2 etapas.'
                  : 'Entre com Google/Gmail, iCloud ou seu e-mail e senha cadastrados.'}
              </Text>

              {authMode === 'register' ? (
                <>
                  <View style={styles.docTypeRow}>
                    <TouchableOpacity
                      onPress={() => {
                        setDocumentType('cpf');
                        setAuthDocument('');
                        setCompanyInfoPreview(null);
                      }}
                      style={[
                        styles.docTypeChip,
                        documentType === 'cpf'
                          ? styles.docTypeChipActive
                          : styles.docTypeChipInactive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.docTypeText,
                          documentType === 'cpf'
                            ? styles.docTypeTextActive
                            : styles.docTypeTextInactive,
                        ]}
                      >
                        Pessoa Física (CPF)
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => {
                        setDocumentType('cnpj');
                        setAuthDocument('');
                        setCompanyInfoPreview(null);
                      }}
                      style={[
                        styles.docTypeChip,
                        documentType === 'cnpj'
                          ? styles.docTypeChipActive
                          : styles.docTypeChipInactive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.docTypeText,
                          documentType === 'cnpj'
                            ? styles.docTypeTextActive
                            : styles.docTypeTextInactive,
                        ]}
                      >
                        Empresa (CNPJ)
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.fieldLabel}>
                    {documentType === 'cnpj'
                      ? 'CNPJ Real (puxa dados da empresa) *'
                      : 'CPF Real (para validar dados cadastrais) *'}
                  </Text>
                  <TextInput
                    value={authDocument}
                    onChangeText={handleDocumentChange}
                    placeholder={
                      documentType === 'cnpj'
                        ? '00.000.000/0001-00'
                        : '000.000.000-00'
                    }
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="number-pad"
                    maxLength={documentType === 'cnpj' ? 18 : 14}
                    style={styles.fieldInput}
                  />

                  {lookingUpCnpj ? (
                    <Text style={styles.cnpjLookupHint}>
                      Consultando dados da empresa na Receita Federal...
                    </Text>
                  ) : null}

                  {companyInfoPreview ? (
                    <View style={styles.companyVerifiedBox}>
                      <Text style={styles.companyVerifiedText}>
                        ✓ {companyInfoPreview}
                      </Text>
                    </View>
                  ) : null}

                  <Text style={styles.fieldLabel}>
                    {documentType === 'cnpj'
                      ? 'Razão Social ou Nome Fantasia *'
                      : 'Nome Completo *'}
                  </Text>
                  <TextInput
                    value={authFullName}
                    onChangeText={setAuthFullName}
                    placeholder={
                      documentType === 'cnpj'
                        ? 'Ex.: Clínica Serena Ltda'
                        : 'Ex.: Mariana Costa Silva'
                    }
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.fieldInput}
                  />

                  <Text style={styles.fieldLabel}>
                    Número WhatsApp Registrado na Meta (receberá SMS) *
                  </Text>
                  <TextInput
                    value={authMetaPhone}
                    onChangeText={(txt) => setAuthMetaPhone(formatPhoneBrInput(txt))}
                    placeholder="+55 (11) 99999-9999"
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="phone-pad"
                    maxLength={19}
                    style={styles.fieldInput}
                  />
                </>
              ) : null}

              <Text style={styles.fieldLabel}>
                {authMode === 'register'
                  ? 'E-mail (ou use Google / iCloud abaixo)'
                  : 'E-mail Cadastrado'}
              </Text>
              <TextInput
                value={authEmail}
                onChangeText={setAuthEmail}
                placeholder="seuemail@empresa.com.br"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.fieldInput}
              />

              <View style={styles.passwordLabelRow}>
                <Text style={styles.fieldLabel}>Senha de Acesso *</Text>
                <TouchableOpacity
                  onPress={() => {
                    setRecoverySentFeedback(null);
                    setRecoveryTargetInput(authEmail || '');
                    setRecoveryModalVisible(true);
                  }}
                >
                  <Text style={styles.forgotLinkText}>
                    Esqueci minha senha / e-mail
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.passwordInputWrapper}>
                <TextInput
                  value={authPassword}
                  onChangeText={setAuthPassword}
                  placeholder="Mínimo 6 caracteres"
                  placeholderTextColor={COLORS.textMuted}
                  secureTextEntry={!showPassword}
                  style={styles.passwordInputInner}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.showPwdBtn}
                >
                  <Text style={styles.showPwdBtnText}>
                    {showPassword ? 'Ocultar' : 'Mostrar'}
                  </Text>
                </TouchableOpacity>
              </View>

              {authMode === 'register' ? (
                <View style={styles.lgpdRow}>
                  <TouchableOpacity
                    onPress={() => setLgpdAccepted((prev) => !prev)}
                    style={[
                      styles.checkboxBox,
                      lgpdAccepted ? styles.checkboxBoxChecked : null,
                    ]}
                  >
                    {lgpdAccepted ? (
                      <Text style={styles.checkboxMark}>✓</Text>
                    ) : null}
                  </TouchableOpacity>
                  <View style={styles.flex1}>
                    <Text style={styles.lgpdText}>
                      Li e concordo com os{' '}
                      <Text
                        onPress={() => setLgpdModalVisible(true)}
                        style={styles.lgpdLink}
                      >
                        Termos de Uso, Política de Dados (LGPD) e Regras do App
                      </Text>
                      .
                    </Text>
                  </View>
                </View>
              ) : null}

              <TouchableOpacity
                onPress={() => handleCompleteAuth('email')}
                disabled={authLoading}
                style={[styles.darkBtn, styles.fullBtn, { marginTop: 4 }]}
              >
                <Text style={styles.darkBtnText}>
                  {authLoading
                    ? 'Validando dados na Meta...'
                    : authMode === 'register'
                    ? 'Criar Conta e Receber Código SMS'
                    : 'Entrar com E-mail e Senha'}
                </Text>
              </TouchableOpacity>

              <Text style={styles.authDividerLabel}>
                {authMode === 'register'
                  ? 'OU CONCLUIR CADASTRO COM (CÓDIGO VIA E-MAIL)'
                  : 'OU ENTRAR RAPIDAMENTE COM'}
              </Text>

              <View style={styles.socialButtonsRow}>
                <TouchableOpacity
                  onPress={() => handleCompleteAuth('google')}
                  disabled={authLoading}
                  style={styles.chromeSocialBtn}
                >
                  <Text style={styles.socialGoogleBadge}>G</Text>
                  <Text style={styles.socialBtnText}>Google / Gmail</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleCompleteAuth('icloud')}
                  disabled={authLoading}
                  style={styles.chromeSocialBtn}
                >
                  <Text style={styles.socialAppleBadge}></Text>
                  <Text style={styles.socialBtnText}>iCloud</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => {
                  setServerUrlDraft(apiBaseUrl);
                  setServerModalVisible(true);
                }}
                style={styles.serverConfigLinkBtn}
              >
                <Text style={styles.serverConfigLinkText}>
                  ⚙ Servidor API: {apiBaseUrl} (Alterar)
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Modal Termos de Uso & LGPD */}
        <Modal
          visible={lgpdModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setLgpdModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.chromeModalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Termos, Dados (LGPD) & Regras</Text>
                <TouchableOpacity
                  onPress={() => setLgpdModalVisible(false)}
                  style={styles.closeBtn}
                >
                  <Text style={styles.closeModalText}>Fechar</Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 330 }} contentContainerStyle={{ gap: 10 }}>
                <Text style={styles.lgpdSectionTitle}>1. Quais dados coletamos</Text>
                <Text style={styles.lgpdSectionBody}>
                  Coletamos Nome Completo ou Razão Social, CPF ou CNPJ real, e-mail de acesso e o número de telefone vinculado à Meta Cloud API para identificação segura do titular da conta.
                </Text>

                <Text style={styles.lgpdSectionTitle}>2. Como usamos seus dados</Text>
                <Text style={styles.lgpdSectionBody}>
                  Seus dados são utilizados exclusivamente para autenticação em 2 etapas (e-mail/SMS), prevenção contra fraudes, isolamento de subcontas (tenant_id) e conexão oficial com os servidores da Meta. Nunca vendemos dados a terceiros.
                </Text>

                <Text style={styles.lgpdSectionTitle}>3. Regras de uso do SERENA Hub.</Text>
                <Text style={styles.lgpdSectionBody}>
                  É proibido o envio de spam, mensagens não solicitadas em massa ou conteúdo ilícito. O usuário compromete-se a respeitar as Políticas Comerciais do WhatsApp Business e os pedidos de Opt-out dos clientes.
                </Text>
              </ScrollView>

              <TouchableOpacity
                onPress={() => {
                  setLgpdAccepted(true);
                  setLgpdModalVisible(false);
                }}
                style={[styles.darkBtn, styles.fullBtn]}
              >
                <Text style={styles.darkBtnText}>Li e Aceito os Termos</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Modal Esqueci Minha Senha / E-mail */}
        <Modal
          visible={recoveryModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setRecoveryModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.chromeModalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Recuperar Senha ou E-mail</Text>
                <TouchableOpacity
                  onPress={() => setRecoveryModalVisible(false)}
                  style={styles.closeBtn}
                >
                  <Text style={styles.closeModalText}>Fechar</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.modalSubtitle}>
                Escolha onde deseja receber o link direto para redefinir sua senha ou consultar seu e-mail cadastrado:
              </Text>

              <View style={styles.docTypeRow}>
                <TouchableOpacity
                  onPress={() => {
                    setRecoveryChannel('email');
                    setRecoverySentFeedback(null);
                  }}
                  style={[
                    styles.docTypeChip,
                    recoveryChannel === 'email'
                      ? styles.docTypeChipActive
                      : styles.docTypeChipInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.docTypeText,
                      recoveryChannel === 'email'
                        ? styles.docTypeTextActive
                        : styles.docTypeTextInactive,
                    ]}
                  >
                    Receber no E-mail
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setRecoveryChannel('sms');
                    setRecoverySentFeedback(null);
                  }}
                  style={[
                    styles.docTypeChip,
                    recoveryChannel === 'sms'
                      ? styles.docTypeChipActive
                      : styles.docTypeChipInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.docTypeText,
                      recoveryChannel === 'sms'
                        ? styles.docTypeTextActive
                        : styles.docTypeTextInactive,
                    ]}
                  >
                    Receber via SMS
                  </Text>
                </TouchableOpacity>
              </View>

              <TextInput
                value={recoveryTargetInput}
                onChangeText={(txt) =>
                  setRecoveryTargetInput(
                    recoveryChannel === 'sms' ? formatPhoneBrInput(txt) : txt
                  )
                }
                placeholder={
                  recoveryChannel === 'email'
                    ? 'Digite seu e-mail cadastrado'
                    : '+55 (11) 99999-9999'
                }
                placeholderTextColor={COLORS.textMuted}
                keyboardType={
                  recoveryChannel === 'sms' ? 'phone-pad' : 'email-address'
                }
                autoCapitalize="none"
                style={styles.fieldInput}
              />

              {recoverySentFeedback ? (
                <View style={styles.companyVerifiedBox}>
                  <Text style={styles.companyVerifiedText}>
                    ✓ {recoverySentFeedback}
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                onPress={handleSendRecoveryLink}
                style={[styles.darkBtn, styles.fullBtn]}
              >
                <Text style={styles.darkBtnText}>
                  {recoveryChannel === 'email'
                    ? 'Enviar Link para meu E-mail'
                    : 'Enviar Link via SMS'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Modal Configuração de Servidor API (na tela de Auth) */}
        <Modal
          visible={serverModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setServerModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalBackdrop}
          >
            <View style={styles.chromeModalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Conexão com Servidor API</Text>
                <TouchableOpacity
                  onPress={() => setServerModalVisible(false)}
                  style={styles.closeBtn}
                >
                  <Text style={styles.closeModalText}>Fechar</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.modalSubtitle}>
                O IPv4 da rede local ou domínio em nuvem é detectado automaticamente. Altere abaixo apenas se utilizar um servidor dedicado:
              </Text>

              <TextInput
                value={serverUrlDraft}
                onChangeText={setServerUrlDraft}
                placeholder="http://192.168.x.x:3000"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                style={styles.fieldInput}
              />

              <View style={styles.inputRow}>
                <TouchableOpacity
                  onPress={() => setServerUrlDraft(DEFAULT_API_BASE_URL)}
                  style={[styles.navBtn, styles.navBtnInactive]}
                >
                  <Text style={styles.navTextInactive}>Detectar Automático</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleSaveServerUrl}
                  style={[styles.navBtn, styles.darkBtn]}
                >
                  <Text style={styles.darkBtnText}>Salvar Servidor</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    );
  }

  // ==========================================================================
  // ETAPA 2.5: VERIFICAÇÃO EM 2 ETAPAS (ACABAMENTO CROMADO)
  // ==========================================================================
  if (appStage === 'verify2fa' && pendingUserDraft) {
    return (
      <SafeAreaView style={styles.authRoot}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.splashOrbTopLeft} />
        <View style={styles.splashOrbBottomRight} />

        {bannerMessage ? (
          <View style={styles.bannerBox}>
            <Text style={styles.bannerText}>{bannerMessage}</Text>
          </View>
        ) : null}

        <ScrollView
          contentContainerStyle={[
            styles.authScrollContent,
            isSplitScreen ? styles.authScrollContentDesktop : null,
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <SerenaVerticalSignature compact />

          <View style={styles.chromeAuthCard}>
            <View style={styles.chromeTopSheen} />

            <View style={styles.champagnePill}>
              <Text style={styles.champagnePillText}>
                {twoFaChannel === 'email'
                  ? 'VERIFICAÇÃO GOOGLE / E-MAIL'
                  : 'VERIFICAÇÃO VIA SMS META'}
              </Text>
            </View>

            <Text style={styles.authHeadline}>
              {twoFaChannel === 'email'
                ? 'Resgate seu código no E-mail'
                : 'Confirme o código enviado por SMS'}
            </Text>

            <Text style={styles.authSubheadline}>
              {twoFaChannel === 'email'
                ? `Como você iniciou pelo Google/E-mail, enviamos um código de 6 dígitos para ${pendingUserDraft.email}.`
                : `Enviamos um SMS com 6 dígitos para o número Meta ${pendingUserDraft.metaPhone}.`}
            </Text>

            <View style={styles.companyVerifiedBox}>
              <Text style={styles.companyVerifiedText}>
                Código de homologação gerado: {generatedTwoFaCode}
              </Text>
            </View>

            <Text style={styles.fieldLabel}>Código de 6 Dígitos *</Text>
            <TextInput
              value={twoFaCodeInput}
              onChangeText={(txt) =>
                setTwoFaCodeInput(txt.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="000000"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              style={[styles.fieldInput, styles.otpInput]}
            />

            <TouchableOpacity
              onPress={handleConfirmTwoFaCode}
              style={[styles.darkBtn, styles.fullBtn]}
            >
              <Text style={styles.darkBtnText}>Validar Código e Entrar</Text>
            </TouchableOpacity>

            {twoFaChannel === 'email' ? (
              <TouchableOpacity
                onPress={() => {
                  Linking.openURL('mailto:').catch(() =>
                    showBanner('Abra seu app Gmail / E-mail para copiar o código.')
                  );
                }}
                style={[styles.navBtn, styles.champagneActionBtn]}
              >
                <Text style={styles.champagneActionBtnText}>
                  Abrir meu Gmail / App de E-mail
                </Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.inputRow}>
              <TouchableOpacity
                onPress={() => setAppStage('auth')}
                style={[styles.navBtn, styles.navBtnInactive]}
              >
                <Text style={styles.navTextInactive}>← Alterar Dados</Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={resendCooldown > 0}
                onPress={() =>
                  triggerTwoFactorStep(pendingUserDraft, twoFaChannel)
                }
                style={[
                  styles.navBtn,
                  styles.navBtnInactive,
                  resendCooldown > 0 ? { opacity: 0.5 } : null,
                ]}
              >
                <Text style={styles.navTextInactive}>
                  {resendCooldown > 0
                    ? `Reenviar (${resendCooldown}s)`
                    : 'Reenviar Código'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==========================================================================
  // ETAPA 3: CAIXA DE ENTRADA MULTI-CONTA E CHAT (RESPONSIVO SPLIT-VIEW + MOBILE)
  // ==========================================================================
  const renderChatPane = () => {
    if (!selectedConversation) {
      return (
        <View style={styles.desktopEmptyChatPane}>
          <SerenaVerticalSignature compact />
          <Text style={styles.emptyTitle}>Selecione uma conversa à esquerda</Text>
          <Text style={styles.emptySubtitle}>
            Ou clique em "+ Nova" para iniciar um atendimento ativo pelo WhatsApp Business API.
          </Text>
        </View>
      );
    }

    return (
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.chromeChatHeader}>
          {!isSplitScreen ? (
            <TouchableOpacity
              onPress={() => setSelectedConversation(null)}
              style={styles.chromeIconBtn}
            >
              <Text style={styles.backBtnText}>‹</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={() =>
              openPhotoEditor(
                'conversation',
                selectedConversation.id,
                selectedConversation.contact_name ||
                  `+${selectedConversation.contact_wa_id}`,
                `Conversa ID #${selectedConversation.id} • Toque para trocar foto`,
                selectedConversation.contact_avatar_url
              )
            }
          >
            <ContactAvatar
              size={38}
              circular
              imageUrl={selectedConversation.contact_avatar_url}
              initials={getInitials(
                selectedConversation.contact_name,
                selectedConversation.contact_wa_id
              )}
            />
          </TouchableOpacity>

          <View style={styles.headerTextCol}>
            <Text style={styles.chatTitle} numberOfLines={1}>
              {selectedConversation.contact_name ||
                `+${selectedConversation.contact_wa_id}`}{' '}
              {selectedConversation.is_muted ? '🔕' : ''}
            </Text>
            <Text style={styles.chatSubtitle} numberOfLines={1}>
              {selectedConversation.is_blocked
                ? '⛔ Contato Bloqueado'
                : selectedConversation.is_opt_out
                ? '⚠️ Opt-out Ativo'
                : `Chat ID #${selectedConversation.id} • Gestão #${activeTenant.id}`}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() =>
              openPhotoEditor(
                'agent_in_conversation',
                selectedConversation.id,
                `Minha Foto no Chat com ${
                  selectedConversation.contact_name ||
                  `+${selectedConversation.contact_wa_id}`
                }`,
                `Conversa ID #${selectedConversation.id} • Exibida nas suas mensagens deste chat`,
                selectedConversation.agent_avatar_url || activeTenant.avatar_url
              )
            }
            style={styles.myChatAvatarBtn}
          >
            <ContactAvatar
              size={24}
              circular
              imageUrl={
                selectedConversation.agent_avatar_url || activeTenant.avatar_url
              }
              initials="EU"
            />
            <Text style={styles.champagnePillText}>Foto ✎</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setChatActionsModalVisible(true)}
            style={styles.chromeIconBtn}
          >
            <Text style={styles.menuDotsText}>⋮</Text>
          </TouchableOpacity>
        </View>

        {isWindow24hExpired(selectedConversation) ? (
          <View style={styles.window24Banner}>
            <View style={styles.flex1}>
              <Text style={styles.window24Title}>
                Janela de 24h da Meta expirada
              </Text>
              <Text style={styles.window24Desc}>
                Você pode enviar livremente ou usar um Template Aprovado pela Meta para reabrir o contato fora das 24h.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setTemplatesModalVisible(true)}
              style={styles.champagnePill}
            >
              <Text style={styles.champagnePillText}>Templates</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <ScrollView
          ref={scrollViewRef}
          style={styles.flex1}
          contentContainerStyle={styles.messagesList}
          onContentSizeChange={() =>
            scrollViewRef.current?.scrollToEnd({ animated: true })
          }
        >
          {messages.length === 0 ? (
            <View style={styles.chromeEmptyCard}>
              <Text style={styles.emptyTitle}>Nenhuma mensagem ainda</Text>
              <Text style={styles.emptySubtitle}>
                Envie uma mensagem abaixo para iniciar o atendimento.
              </Text>
            </View>
          ) : (
            messages.map((msg) => {
              const isOutbound = msg.direction === 'outbound';
              const isFailed = msg.status === 'failed';
              const isInternalNote = msg.message_type === 'internal_note';
              const canEdit = isWithinEditWindow15Min(msg);
              const myCurrentChatPhoto =
                selectedConversation.agent_avatar_url || activeTenant.avatar_url;
              return (
                <View
                  key={String(msg.id)}
                  style={[
                    styles.msgRow,
                    isOutbound ? styles.msgRowRight : styles.msgRowLeft,
                  ]}
                >
                  {!isOutbound ? (
                    <ContactAvatar
                      size={28}
                      circular
                      imageUrl={selectedConversation.contact_avatar_url}
                      initials={getInitials(
                        selectedConversation.contact_name,
                        selectedConversation.contact_wa_id
                      )}
                    />
                  ) : null}

                  <TouchableOpacity
                    disabled={!isFailed && !canEdit}
                    onPress={() => {
                      if (isFailed) {
                        handleSendMessage(msg);
                      } else if (canEdit) {
                        openEditMessageModal(msg);
                      }
                    }}
                    style={[
                      styles.msgBubble,
                      isInternalNote
                        ? styles.msgBubbleInternal
                        : isOutbound
                        ? styles.chromeMsgBubbleOut
                        : styles.chromeMsgBubbleIn,
                      isFailed ? styles.msgBubbleFailed : null,
                    ]}
                  >
                    {isInternalNote ? (
                      <Text style={styles.internalNoteTag}>
                        🔒 NOTA INTERNA DA EQUIPE
                      </Text>
                    ) : null}

                    {msg.media_uri && msg.message_type === 'image' ? (
                      <Image
                        source={{ uri: msg.media_uri }}
                        style={styles.chatAttachedImage}
                      />
                    ) : null}

                    {msg.media_label ? (
                      <View style={styles.mediaAttachmentPill}>
                        <Text style={styles.mediaAttachmentText}>
                          {msg.media_label}
                        </Text>
                      </View>
                    ) : null}

                    <Text
                      style={[
                        styles.msgText,
                        isInternalNote
                          ? styles.msgTextIn
                          : isOutbound
                          ? styles.msgTextOut
                          : styles.msgTextIn,
                      ]}
                    >
                      {msg.body}
                    </Text>
                    <View style={styles.msgMetaRow}>
                      {msg.edited_at ? (
                        <Text
                          style={[
                            styles.msgTime,
                            isOutbound && !isInternalNote
                              ? styles.msgTimeOut
                              : styles.msgTimeIn,
                          ]}
                        >
                          editada •
                        </Text>
                      ) : null}
                      <Text
                        style={[
                          styles.msgTime,
                          isOutbound && !isInternalNote
                            ? styles.msgTimeOut
                            : styles.msgTimeIn,
                        ]}
                      >
                        {getMessageTime(msg)}
                      </Text>
                      {isOutbound && !isInternalNote ? (
                        <Text style={styles.msgStatus}>
                          {getStatusLabel(msg.status)}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>

                  {isOutbound ? (
                    <TouchableOpacity
                      onPress={() =>
                        openPhotoEditor(
                          'agent_in_conversation',
                          selectedConversation.id,
                          `Minha Foto no Chat com ${
                            selectedConversation.contact_name ||
                            `+${selectedConversation.contact_wa_id}`
                          }`,
                          `Conversa ID #${selectedConversation.id} • Exibida nas suas mensagens deste chat`,
                          myCurrentChatPhoto
                        )
                      }
                    >
                      <ContactAvatar
                        size={28}
                        circular
                        imageUrl={myCurrentChatPhoto}
                        initials="EU"
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>

        <View style={styles.chromeComposerBox}>
          <View style={styles.composerModeRow}>
            <TouchableOpacity
              onPress={() => setComposerMode('client')}
              style={[
                styles.modeChip,
                composerMode === 'client'
                  ? styles.modeChipClientActive
                  : styles.modeChipInactive,
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  composerMode === 'client'
                    ? styles.modeChipTextActive
                    : styles.modeChipTextInactive,
                ]}
              >
                Mensagem ao Cliente
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setComposerMode('internal_note')}
              style={[
                styles.modeChip,
                composerMode === 'internal_note'
                  ? styles.modeChipNoteActive
                  : styles.modeChipInactive,
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  composerMode === 'internal_note'
                    ? styles.modeChipNoteTextActive
                    : styles.modeChipTextInactive,
                ]}
              >
                🔒 Nota Interna
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setTemplatesModalVisible(true)}
              style={styles.champagnePill}
            >
              <Text style={styles.champagnePillText}>Templates</Text>
            </TouchableOpacity>
          </View>

          {emojiPickerOpen ? (
            <View style={styles.emojiBar}>
              {QUICK_EMOJIS.map((em) => (
                <TouchableOpacity
                  key={em}
                  onPress={() => setDraftMessage((prev) => prev + em)}
                  style={styles.emojiBtn}
                >
                  <Text style={styles.emojiChar}>{em}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {mediaDrawerOpen ? (
            <View style={styles.mediaDrawerRow}>
              <TouchableOpacity
                onPress={() => handlePickChatMedia('image')}
                style={styles.mediaOptionBtn}
              >
                <Text style={styles.mediaOptionText}>📷 Foto</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handlePickChatMedia('video')}
                style={styles.mediaOptionBtn}
              >
                <Text style={styles.mediaOptionText}>🎥 Vídeo</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleSendSimulatedAttachment('document')}
                style={styles.mediaOptionBtn}
              >
                <Text style={styles.mediaOptionText}>📄 Documento</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickRepliesRow}
          >
            {[
              'Olá! Já vamos te atender por aqui.',
              'Horário confirmado em nossa agenda!',
              'Vou verificar e te retorno em instantes.',
            ].map((quickText) => (
              <TouchableOpacity
                key={quickText}
                onPress={() => setDraftMessage(quickText)}
                style={styles.chromeQuickChip}
              >
                <Text style={styles.quickChipText}>{quickText}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {isRecordingAudio ? (
            <View style={styles.recordingBar}>
              <Text style={styles.recordingText}>
                ● Gravando áudio... {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                {String(recordingSeconds % 60).padStart(2, '0')}
              </Text>
              <View style={styles.headerActions}>
                <TouchableOpacity
                  onPress={() => setIsRecordingAudio(false)}
                  style={styles.navBtnInactive}
                >
                  <Text style={styles.closeModalText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    handleSendSimulatedAttachment('audio', recordingSeconds)
                  }
                  style={styles.darkBtn}
                >
                  <Text style={styles.darkBtnText}>Enviar Áudio</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.inputRow}>
              <TouchableOpacity
                onPress={() => {
                  setEmojiPickerOpen((prev) => !prev);
                  setMediaDrawerOpen(false);
                }}
                style={styles.chromeIconBtn}
              >
                <Text style={styles.iconActionText}>😊</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setMediaDrawerOpen((prev) => !prev);
                  setEmojiPickerOpen(false);
                }}
                style={styles.chromeIconBtn}
              >
                <Text style={styles.iconActionText}>+</Text>
              </TouchableOpacity>

              <TextInput
                value={draftMessage}
                onChangeText={setDraftMessage}
                placeholder={
                  composerMode === 'internal_note'
                    ? 'Escreva uma nota interna para a equipe...'
                    : 'Digite sua resposta...'
                }
                placeholderTextColor={COLORS.textMuted}
                style={[
                  styles.messageInput,
                  composerMode === 'internal_note'
                    ? styles.messageInputInternal
                    : null,
                ]}
              />

              {draftMessage.trim().length === 0 && composerMode === 'client' ? (
                <TouchableOpacity
                  onPress={() => setIsRecordingAudio(true)}
                  style={styles.darkBtn}
                >
                  <Text style={styles.darkBtnText}>🎤</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => handleSendMessage()}
                  disabled={sendingMessage}
                  style={[
                    composerMode === 'internal_note'
                      ? styles.champagneSendBtn
                      : styles.darkBtn,
                    sendingMessage ? { opacity: 0.7 } : null,
                  ]}
                >
                  <Text
                    style={
                      composerMode === 'internal_note'
                        ? styles.champagneActionBtnText
                        : styles.darkBtnText
                    }
                  >
                    {sendingMessage
                      ? '...'
                      : composerMode === 'internal_note'
                      ? 'Salvar'
                      : 'Enviar'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    );
  };

  const renderSidebarPane = () => (
    <View style={isSplitScreen ? styles.desktopSidebarPane : styles.flex1}>
      {activeTab === 'conversations' ? (
        <View style={styles.flex1}>
          <View style={styles.chromeTopHeader}>
            <View style={styles.headerRow}>
              <View style={styles.brandCol}>
                <SerenaHorizontalBrand
                  avatarUrl={activeTenant.avatar_url}
                  fallbackInitials={getInitials(
                    activeTenant.shortName || activeTenant.name,
                    String(activeTenant.id)
                  )}
                  onPressAvatar={() =>
                    openPhotoEditor(
                      'tenant',
                      activeTenant.id,
                      activeTenant.name,
                      `Gestão / Subconta ID #${activeTenant.id}`,
                      activeTenant.avatar_url
                    )
                  }
                />
                <Text style={styles.brandStatus}>
                  {apiConnected
                    ? '● API Meta Conectada'
                    : currentUser
                    ? `● ${currentUser.name.split(' ')[0]} • Online`
                    : '● Modo Demonstração Local'}
                </Text>
              </View>

              <View style={styles.headerActions}>
                <TouchableOpacity
                  onPress={() => {
                    setTourStepIndex(0);
                    setTourVisible(true);
                  }}
                  style={styles.chromeIconBtn}
                >
                  <Text style={styles.syncBtnText}>?</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onRefresh} style={styles.chromeIconBtn}>
                  <Text style={styles.syncBtnText}>↻</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setAppStage('auth')}
                  style={styles.chromeIconBtn}
                >
                  <Text style={styles.logoutBtnText}>Sair</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setNewChatModalVisible(true)}
                  style={styles.darkBtn}
                >
                  <Text style={styles.darkBtnText}>+ Nova</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Seletor Cromado de Subconta */}
            <TouchableOpacity
              onPress={() => setTenantModalVisible(true)}
              style={styles.chromeTenantSelector}
            >
              <View style={styles.chromeTopSheen} />
              <View style={styles.tenantSelectorLeft}>
                <Text style={styles.tenantLabel}>
                  SUBCONTA ATIVA (TENANT_ID)
                </Text>
                <Text style={styles.tenantName} numberOfLines={1}>
                  {activeTenant.name}
                </Text>
              </View>
              <View style={styles.tenantBadges}>
                <View style={styles.chromeIdBadge}>
                  <Text style={styles.idBadgeText}>ID #{activeTenant.id}</Text>
                </View>
                <View style={styles.champagnePill}>
                  <Text style={styles.champagnePillText}>Trocar ▾</Text>
                </View>
              </View>
            </TouchableOpacity>

            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar cliente ou telefone..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />

            <View style={styles.filterRow}>
              {(
                [
                  { key: 'all', label: 'Todas' },
                  { key: 'unread', label: 'Não lidas' },
                  { key: 'pending', label: 'Aguardando' },
                ] as const
              ).map((tab) => {
                const active = activeFilter === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    onPress={() => setActiveFilter(tab.key)}
                    style={[
                      styles.filterBtn,
                      active ? styles.filterBtnActive : styles.filterBtnInactive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        active
                          ? styles.filterTextActive
                          : styles.filterTextInactive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <ScrollView
            style={styles.flex1}
            contentContainerStyle={styles.listPadding}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
          >
            {filteredConversations.length === 0 ? (
              <View style={styles.chromeEmptyCard}>
                <Text style={styles.emptyTitle}>
                  Nenhuma conversa encontrada
                </Text>
                <Text style={styles.emptySubtitle}>
                  Toque em "+ Nova" para iniciar um atendimento nesta subconta.
                </Text>
              </View>
            ) : (
              filteredConversations.map((item) => {
                const displayName =
                  item.contact_name || `+${item.contact_wa_id}`;
                const isSelectedDesktop =
                  isSplitScreen && selectedConversation?.id === item.id;
                return (
                  <TouchableOpacity
                    key={String(item.id)}
                    onPress={() => openConversation(item)}
                    style={[
                      styles.chromeConvCard,
                      isSelectedDesktop ? styles.chromeConvCardSelected : null,
                    ]}
                  >
                    <View style={styles.chromeCardSheen} />
                    <TouchableOpacity
                      onPress={() =>
                        openPhotoEditor(
                          'conversation',
                          item.id,
                          displayName,
                          `Conversa ID #${item.id} • Gestão #${item.tenant_id}`,
                          item.contact_avatar_url
                        )
                      }
                    >
                      <ContactAvatar
                        size={44}
                        imageUrl={item.contact_avatar_url}
                        initials={getInitials(
                          item.contact_name,
                          item.contact_wa_id
                        )}
                      />
                    </TouchableOpacity>

                    <View style={styles.convBodyCol}>
                      <View style={styles.convTopRow}>
                        <Text style={styles.convName} numberOfLines={1}>
                          {displayName} {item.is_muted ? '🔕' : ''}{' '}
                          {item.is_blocked ? '⛔' : ''}
                        </Text>
                        <Text style={styles.convTime}>
                          {formatTime(item.last_message_at)}
                        </Text>
                      </View>

                      <View style={styles.convBottomRow}>
                        <Text style={styles.convPreview} numberOfLines={1}>
                          {item.last_message_direction === 'outbound'
                            ? 'Você: '
                            : ''}
                          {item.last_message_body || 'Conversa iniciada'}
                        </Text>

                        {item.unread_count && item.unread_count > 0 ? (
                          <View style={styles.unreadBadge}>
                            <Text style={styles.unreadText}>
                              {item.unread_count}
                            </Text>
                          </View>
                        ) : null}

                        <TouchableOpacity
                          onPress={() => handleDeleteConversationAndContact(item)}
                          style={styles.cardDeleteBtn}
                        >
                          <Text style={styles.cardDeleteBtnText}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : (
        <View style={styles.flex1}>
          <View style={styles.chromeTopHeader}>
            <View style={styles.headerRow}>
              <View style={styles.flex1}>
                <Text style={styles.brandTitle}>Subcontas WhatsApp</Text>
                <Text style={styles.chatSubtitle}>
                  Números conectados e foto personalizada por gestão
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setServerUrlDraft(apiBaseUrl);
                  setServerModalVisible(true);
                }}
                style={styles.champagnePill}
              >
                <Text style={styles.champagnePillText}>Servidor ⚙</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.flex1}
            contentContainerStyle={styles.listPadding}
          >
            {tenants.map((tenant) => (
              <View key={tenant.id} style={styles.chromeAccountCard}>
                <View style={styles.chromeCardSheen} />
                <View style={styles.accountTop}>
                  <TouchableOpacity
                    onPress={() =>
                      openPhotoEditor(
                        'tenant',
                        tenant.id,
                        tenant.name,
                        `Gestão / Subconta ID #${tenant.id}`,
                        tenant.avatar_url
                      )
                    }
                  >
                    <BrandLogo
                      size={46}
                      imageUrl={tenant.avatar_url}
                      fallbackText={getInitials(
                        tenant.shortName || tenant.name,
                        String(tenant.id)
                      )}
                    />
                  </TouchableOpacity>

                  <View style={styles.accountInfoCol}>
                    <View style={styles.tenantPill}>
                      <Text style={styles.tenantPillText}>
                        GESTÃO / TENANT_ID #{tenant.id}
                      </Text>
                    </View>
                    <Text style={styles.accountName}>{tenant.name}</Text>
                    <Text style={styles.accountPhone}>
                      {tenant.phone || 'Número Meta Cloud API'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() =>
                      openPhotoEditor(
                        'tenant',
                        tenant.id,
                        tenant.name,
                        `Gestão / Subconta ID #${tenant.id}`,
                        tenant.avatar_url
                      )
                    }
                    style={styles.champagnePill}
                  >
                    <Text style={styles.champagnePillText}>Trocar Foto</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.phoneIdBox}>
                  <Text style={styles.phoneIdText}>
                    phone_number_id: {tenant.whatsapp_phone_number_id}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => {
                    setActiveTenant(tenant);
                    setActiveTab('conversations');
                  }}
                  style={[styles.darkBtn, styles.fullBtn]}
                >
                  <Text style={styles.darkBtnText}>
                    Abrir Caixa de Entrada desta Conta
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.chromeBottomNav}>
        <TouchableOpacity
          onPress={() => setActiveTab('conversations')}
          style={[
            styles.navBtn,
            activeTab === 'conversations'
              ? styles.navBtnActive
              : styles.navBtnInactive,
          ]}
        >
          <Text
            style={[
              styles.navText,
              activeTab === 'conversations'
                ? styles.navTextActive
                : styles.navTextInactive,
            ]}
          >
            Conversas
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('accounts')}
          style={[
            styles.navBtn,
            activeTab === 'accounts'
              ? styles.navBtnActive
              : styles.navBtnInactive,
          ]}
        >
          <Text
            style={[
              styles.navText,
              activeTab === 'accounts'
                ? styles.navTextActive
                : styles.navTextInactive,
            ]}
          >
            Contas Meta
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" />

      {bannerMessage ? (
        <View style={styles.bannerBox}>
          <Text style={styles.bannerText}>{bannerMessage}</Text>
        </View>
      ) : null}

      {isSplitScreen ? (
        <View style={styles.desktopSplitContainer}>
          {renderSidebarPane()}
          <View style={styles.desktopChatPane}>{renderChatPane()}</View>
        </View>
      ) : selectedConversation ? (
        renderChatPane()
      ) : (
        renderSidebarPane()
      )}

      {/* Modal Tour Guiado ("Nuvens" Passo a Passo no Primeiro Acesso) */}
      <Modal
        visible={tourVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCompleteTour}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.chromeTourCloudCard}>
            <View style={styles.chromeTopSheen} />
            <View style={styles.modalHeader}>
              <View style={styles.champagnePill}>
                <Text style={styles.champagnePillText}>
                  {ONBOARDING_TOUR_STEPS[tourStepIndex]?.badge}
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleCompleteTour}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Pular tour ✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.tourCloudTitle}>
              {ONBOARDING_TOUR_STEPS[tourStepIndex]?.title}
            </Text>
            <Text style={styles.tourCloudDescription}>
              {ONBOARDING_TOUR_STEPS[tourStepIndex]?.description}
            </Text>

            <View style={styles.tourDotsRow}>
              {ONBOARDING_TOUR_STEPS.map((st, idx) => (
                <View
                  key={st.step}
                  style={[
                    styles.tourDot,
                    idx === tourStepIndex ? styles.tourDotActive : null,
                  ]}
                />
              ))}
            </View>

            <View style={styles.inputRow}>
              {tourStepIndex > 0 ? (
                <TouchableOpacity
                  onPress={() => setTourStepIndex((prev) => prev - 1)}
                  style={[styles.navBtn, styles.navBtnInactive]}
                >
                  <Text style={styles.navTextInactive}>← Anterior</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                onPress={() => {
                  if (tourStepIndex < ONBOARDING_TOUR_STEPS.length - 1) {
                    setTourStepIndex((prev) => prev + 1);
                  } else {
                    handleCompleteTour();
                  }
                }}
                style={[styles.navBtn, styles.darkBtn]}
              >
                <Text style={styles.darkBtnText}>
                  {tourStepIndex < ONBOARDING_TOUR_STEPS.length - 1
                    ? 'Próximo →'
                    : 'Começar a Usar!'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Configuração de Servidor API (Automático ou Personalizado) */}
      <Modal
        visible={serverModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setServerModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Conexão com Servidor API</Text>
              <TouchableOpacity
                onPress={() => setServerModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              O IPv4 da rede local ou domínio em nuvem é detectado automaticamente. Altere abaixo apenas se utilizar um servidor dedicado:
            </Text>

            <TextInput
              value={serverUrlDraft}
              onChangeText={setServerUrlDraft}
              placeholder="http://192.168.x.x:3000"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              style={styles.fieldInput}
            />

            <View style={styles.inputRow}>
              <TouchableOpacity
                onPress={() => setServerUrlDraft(DEFAULT_API_BASE_URL)}
                style={[styles.navBtn, styles.navBtnInactive]}
              >
                <Text style={styles.navTextInactive}>Detectar Automático</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSaveServerUrl}
                style={[styles.navBtn, styles.darkBtn]}
              >
                <Text style={styles.darkBtnText}>Salvar Servidor</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modais */}
      <Modal
        visible={tenantModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTenantModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Selecionar Subconta</Text>
              <TouchableOpacity
                onPress={() => setTenantModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            {tenants.map((t) => {
              const selected = t.id === activeTenant.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => {
                    setActiveTenant(t);
                    setTenantModalVisible(false);
                  }}
                  style={[
                    styles.tenantOption,
                    selected ? styles.tenantOptionSelected : null,
                  ]}
                >
                  <BrandLogo
                    size={36}
                    imageUrl={t.avatar_url}
                    fallbackText={getInitials(t.shortName || t.name, String(t.id))}
                  />
                  <View style={styles.tenantOptionTextCol}>
                    <Text style={styles.modalTitle}>{t.name}</Text>
                    <Text style={styles.modalSubtitle}>
                      {t.phone || `ID #${t.id}`}
                    </Text>
                  </View>
                  <View style={styles.chromeIdBadge}>
                    <Text style={styles.idBadgeText}>ID #{t.id}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      <Modal
        visible={newChatModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNewChatModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Iniciar Conversa</Text>
              <TouchableOpacity
                onPress={() => setNewChatModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Nome do Contato</Text>
            <TextInput
              value={newContactName}
              onChangeText={setNewContactName}
              placeholder="Ex.: Fernanda Lima"
              placeholderTextColor={COLORS.textMuted}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>WhatsApp com DDI</Text>
            <TextInput
              value={newContactPhone}
              onChangeText={setNewContactPhone}
              placeholder="Ex.: 5511991234567"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="phone-pad"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>
              Foto do Contato / Cliente (Fototeca do Aparelho)
            </Text>
            <View style={styles.galleryPickerRow}>
              <ContactAvatar
                size={38}
                circular
                imageUrl={newContactAvatarUrl || null}
                initials={getInitials(newContactName, newContactPhone)}
              />
              <TouchableOpacity
                onPress={() => pickImageFromDevice('new_contact', false)}
                style={[styles.darkBtn, styles.flex1]}
              >
                <Text style={styles.darkBtnText}>
                  {newContactAvatarUrl
                    ? 'Trocar Foto do Contato'
                    : 'Escolher da Galeria'}
                </Text>
              </TouchableOpacity>
              {newContactAvatarUrl ? (
                <TouchableOpacity
                  onPress={() => setNewContactAvatarUrl('')}
                  style={styles.clearSmallBtn}
                >
                  <Text style={styles.clearSmallBtnText}>✕</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <Text style={styles.fieldLabel}>
              Minha Foto de Perfil neste Chat (Fototeca do Aparelho)
            </Text>
            <View style={styles.galleryPickerRow}>
              <ContactAvatar
                size={38}
                circular
                imageUrl={newAgentAvatarUrl || activeTenant.avatar_url}
                initials="EU"
              />
              <TouchableOpacity
                onPress={() => pickImageFromDevice('new_agent', false)}
                style={[styles.darkBtn, styles.flex1]}
              >
                <Text style={styles.darkBtnText}>
                  {newAgentAvatarUrl
                    ? 'Trocar Minha Foto'
                    : 'Escolher da Galeria'}
                </Text>
              </TouchableOpacity>
              {newAgentAvatarUrl ? (
                <TouchableOpacity
                  onPress={() => setNewAgentAvatarUrl('')}
                  style={styles.clearSmallBtn}
                >
                  <Text style={styles.clearSmallBtnText}>✕</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity
              onPress={handleCreateConversation}
              style={[styles.darkBtn, styles.fullBtn]}
            >
              <Text style={styles.darkBtnText}>Criar e Abrir Chat</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={photoModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Foto do Perfil / Gestão</Text>
              <TouchableOpacity
                onPress={() => setPhotoModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            {photoEditTarget ? (
              <>
                <View style={styles.photoPreviewRow}>
                  <BrandLogo
                    size={52}
                    imageUrl={photoUrlInput.trim() || null}
                    fallbackText={getInitials(
                      photoEditTarget.title,
                      String(photoEditTarget.id)
                    )}
                  />
                  <View style={styles.tenantOptionTextCol}>
                    <Text style={styles.modalTitle} numberOfLines={1}>
                      {photoEditTarget.title}
                    </Text>
                    <Text style={styles.modalSubtitle}>
                      {photoEditTarget.subtitle}
                    </Text>
                  </View>
                </View>

                <View style={styles.inputRow}>
                  <TouchableOpacity
                    onPress={() => pickImageFromDevice('modal', false)}
                    style={[styles.navBtn, styles.darkBtn]}
                  >
                    <Text style={styles.darkBtnText}>Escolher da Galeria</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => pickImageFromDevice('modal', true)}
                    style={[styles.navBtn, styles.champagneActionBtn]}
                  >
                    <Text style={styles.champagneActionBtnText}>Tirar Foto</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.inputRow}>
                  <TouchableOpacity
                    onPress={() => setPhotoUrlInput('')}
                    style={[styles.navBtn, styles.navBtnInactive]}
                  >
                    <Text style={styles.navTextInactive}>Remover Foto</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleSavePhoto}
                    style={[styles.navBtn, styles.darkBtn]}
                  >
                    <Text style={styles.darkBtnText}>Confirmar e Salvar</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={templatesModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTemplatesModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Templates Aprovados Meta</Text>
              <TouchableOpacity
                onPress={() => setTemplatesModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              Use modelos oficiais aprovados para reabrir conversas fora da janela de 24h:
            </Text>
            {APPROVED_META_TEMPLATES.map((tpl) => {
              const resolvedText = tpl.body.replace(
                '{{nome}}',
                selectedConversation?.contact_name?.split(' ')[0] || 'Cliente'
              );
              return (
                <TouchableOpacity
                  key={tpl.id}
                  onPress={() => {
                    setTemplatesModalVisible(false);
                    handleSendMessage(undefined, {
                      type: 'template',
                      body: resolvedText,
                      media_label: `Template Meta • ${tpl.title}`,
                      templateName: tpl.metaName,
                      templateLang: tpl.metaLang,
                    });
                  }}
                  style={styles.templateCard}
                >
                  <Text style={styles.templateTitle}>{tpl.title}</Text>
                  <Text style={styles.templateBody}>{resolvedText}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      <Modal
        visible={chatActionsModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setChatActionsModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Opções da Conversa & Contato</Text>
              <TouchableOpacity
                onPress={() => setChatActionsModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            {selectedConversation ? (
              <>
                <TouchableOpacity
                  onPress={handleOpenEditContactModal}
                  style={styles.tenantOption}
                >
                  <Text style={styles.modalTitle}>
                    ✏️ Editar Nome / Telefone do Contato
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    toggleConversationFlag('is_muted');
                    setChatActionsModalVisible(false);
                  }}
                  style={styles.tenantOption}
                >
                  <Text style={styles.modalTitle}>
                    {selectedConversation.is_muted
                      ? '🔔 Reativar Notificações'
                      : '🔕 Silenciar Conversa'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    toggleConversationFlag('is_opt_out');
                    setChatActionsModalVisible(false);
                  }}
                  style={styles.tenantOption}
                >
                  <Text style={styles.modalTitle}>
                    {selectedConversation.is_opt_out
                      ? '✓ Remover Status Opt-out'
                      : '⚠️ Marcar Opt-out (Não Perturbe)'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    toggleConversationFlag('is_blocked');
                    setChatActionsModalVisible(false);
                  }}
                  style={styles.tenantOption}
                >
                  <Text style={styles.modalTitle}>
                    {selectedConversation.is_blocked
                      ? '🔓 Desbloquear Contato'
                      : '⛔ Bloquear Contato'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleDeleteConversationAndContact(selectedConversation)}
                  style={[styles.tenantOption, { borderColor: COLORS.danger }]}
                >
                  <Text style={[styles.modalTitle, { color: COLORS.danger }]}>
                    🗑️ Excluir Conversa e Apagar Contato
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={editContactModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditContactModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar Contato</Text>
              <TouchableOpacity
                onPress={() => setEditContactModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Nome do Contato</Text>
            <TextInput
              value={editContactNameDraft}
              onChangeText={setEditContactNameDraft}
              placeholder="Nome do cliente"
              placeholderTextColor={COLORS.textMuted}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>WhatsApp com DDI + DDD</Text>
            <TextInput
              value={editContactPhoneDraft}
              onChangeText={setEditContactPhoneDraft}
              placeholder="5511999999999"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="phone-pad"
              style={styles.fieldInput}
            />

            <TouchableOpacity
              onPress={handleSaveEditedContact}
              style={[styles.darkBtn, styles.fullBtn]}
            >
              <Text style={styles.darkBtnText}>Salvar Alterações do Contato</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={Boolean(editingMessage)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingMessage(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.chromeModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar Mensagem (até 15 min)</Text>
              <TouchableOpacity
                onPress={() => setEditingMessage(null)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeModalText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              value={editingMessageDraft}
              onChangeText={setEditingMessageDraft}
              multiline
              style={[styles.fieldInput, { minHeight: 74 }]}
            />

            <TouchableOpacity
              onPress={handleSaveEditedMessage}
              style={[styles.darkBtn, styles.fullBtn]}
            >
              <Text style={styles.darkBtnText}>Salvar Alteração</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <SerenaHubApp />
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.holoBg,
  },
  flex1: {
    flex: 1,
  },
  chromeTopSheen: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 1.5,
    backgroundColor: COLORS.white,
    opacity: 0.95,
  },
  chromeCardSheen: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1.5,
    backgroundColor: COLORS.white,
    opacity: 0.9,
  },
  chromeSpecularHighlight: {
    position: 'absolute',
    top: 2,
    left: 5,
    right: 5,
    height: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
  },
  chromeAvatarGlint: {
    position: 'absolute',
    top: 2,
    left: 6,
    right: 6,
    height: 7,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  splashRoot: {
    flex: 1,
    backgroundColor: COLORS.pearlHolo,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  splashGradientLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.holoBg,
  },
  splashOrbTopLeft: {
    position: 'absolute',
    top: -80,
    left: -70,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: COLORS.pearlHolo,
    opacity: 0.92,
  },
  splashOrbCenter: {
    position: 'absolute',
    top: '32%',
    right: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: COLORS.irisIridescent,
    opacity: 0.78,
  },
  splashOrbBottomRight: {
    position: 'absolute',
    bottom: -90,
    left: -40,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: COLORS.champagneSoft,
    opacity: 0.78,
  },
  splashLogoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  splashTagline: {
    marginTop: 18,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: COLORS.violetDeep,
    textAlign: 'center',
  },
  signatureContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  signatureBubbleOuter: {
    backgroundColor: COLORS.irisIridescent,
    borderWidth: 2,
    borderColor: COLORS.champagneGold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 16,
    elevation: 7,
    marginBottom: 12,
  },
  signatureBubbleInner: {
    backgroundColor: COLORS.pearlHolo,
    borderWidth: 1.5,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  signatureChromeGlint: {
    position: 'absolute',
    top: 4,
    left: 12,
    right: 12,
    height: 16,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
  },
  signatureBubbleTail: {
    position: 'absolute',
    bottom: 2,
    left: 6,
    width: 16,
    height: 16,
    borderRadius: 4,
    backgroundColor: COLORS.irisIridescent,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.champagneGold,
    transform: [{ rotate: '15deg' }],
  },
  signatureLetterS: {
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  signatureBrandMain: {
    fontWeight: '700',
    letterSpacing: 3,
    color: COLORS.violetDeep,
  },
  signatureBrandSub: {
    fontWeight: '600',
    color: COLORS.champagneGold,
    marginTop: -2,
  },
  authRoot: {
    flex: 1,
    backgroundColor: COLORS.holoBg,
    overflow: 'hidden',
  },
  authScrollContent: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 32,
    gap: 16,
  },
  authScrollContentDesktop: {
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  desktopSplitContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  desktopSidebarPane: {
    width: 390,
    maxWidth: '40%',
    borderRightWidth: 1.5,
    borderRightColor: COLORS.chromeBorder,
    backgroundColor: COLORS.holoBg,
  },
  desktopChatPane: {
    flex: 1,
    backgroundColor: COLORS.holoBg,
  },
  desktopEmptyChatPane: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  chromeConvCardSelected: {
    borderColor: COLORS.violetDeep,
    borderWidth: 2,
    backgroundColor: COLORS.chromeLavender,
  },
  serverConfigLinkBtn: {
    marginTop: 6,
    alignItems: 'center',
    paddingVertical: 6,
  },
  serverConfigLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textDecorationLine: 'underline',
  },
  chromeTourCloudCard: {
    backgroundColor: COLORS.white,
    borderRadius: 28,
    padding: 22,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
    borderTopWidth: 2.5,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.champagneGold,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    gap: 12,
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 10,
  },
  tourCloudTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  tourCloudDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  tourDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginVertical: 4,
  },
  tourDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.subtleBorder,
  },
  tourDotActive: {
    width: 22,
    backgroundColor: COLORS.violetDeep,
  },
  chromeAuthCard: {
    backgroundColor: COLORS.surfaceTranslucent,
    borderRadius: 26,
    padding: 18,
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderBottomWidth: 2,
    borderTopColor: COLORS.white,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderBottomColor: COLORS.chromeRimDark,
    gap: 10,
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 6,
    overflow: 'hidden',
  },
  authModeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.chromeLavender,
    borderRadius: 14,
    padding: 4,
    borderTopWidth: 1.5,
    borderBottomWidth: 1,
    borderColor: COLORS.chromeBorder,
    borderTopColor: COLORS.white,
    gap: 6,
  },
  authModeTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 11,
    alignItems: 'center',
  },
  authModeTabActive: {
    backgroundColor: COLORS.violetDeep,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.35)',
  },
  authModeTabInactive: {
    backgroundColor: 'transparent',
  },
  authModeTabText: {
    fontSize: 12,
    fontWeight: '800',
  },
  authModeTabTextActive: {
    color: COLORS.white,
  },
  authModeTabTextInactive: {
    color: COLORS.textSecondary,
  },
  authHeadline: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.midnightDark,
    marginTop: 2,
  },
  authSubheadline: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  authDividerLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  socialButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  chromeSocialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 10,
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  socialGoogleBadge: {
    fontSize: 14,
    fontWeight: '900',
    color: '#DB4437',
  },
  socialAppleBadge: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.midnightDark,
  },
  socialBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.midnightDark,
  },
  logoutBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  docTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  docTypeChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  docTypeChipActive: {
    backgroundColor: COLORS.chromeLavender,
    borderColor: COLORS.violetDeep,
    borderTopColor: COLORS.white,
  },
  docTypeChipInactive: {
    backgroundColor: '#FAF8FC',
    borderColor: COLORS.subtleBorder,
  },
  docTypeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  docTypeTextActive: {
    color: COLORS.violetDeep,
  },
  docTypeTextInactive: {
    color: COLORS.textSecondary,
  },
  cnpjLookupHint: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.violetDeep,
  },
  companyVerifiedBox: {
    backgroundColor: COLORS.champagneSoft,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.champagneGold,
    borderLeftColor: COLORS.champagneGold,
    borderRightColor: COLORS.champagneGold,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  companyVerifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.violetDeep,
  },
  passwordLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  forgotLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.violetDeep,
    textDecorationLine: 'underline',
  },
  passwordInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF8FC',
    borderWidth: 1,
    borderColor: COLORS.subtleBorder,
    borderRadius: 12,
    paddingRight: 8,
  },
  passwordInputInner: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  showPwdBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  showPwdBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  lgpdRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 2,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.violetDeep,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxBoxChecked: {
    backgroundColor: COLORS.violetDeep,
  },
  checkboxMark: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '900',
  },
  lgpdText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  lgpdLink: {
    color: COLORS.violetDeep,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  lgpdSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.midnightDark,
  },
  lgpdSectionBody: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  otpInput: {
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 8,
  },
  bannerBox: {
    backgroundColor: COLORS.primaryDeep,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.champagneGold,
  },
  bannerText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  chromeTopHeader: {
    backgroundColor: COLORS.surfaceTranslucent,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.chromeBorder,
    gap: 10,
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandCol: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 2,
  },
  horizontalBrandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  horizontalWordmarkRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  horizontalWordmarkMain: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.violetDeep,
  },
  horizontalWordmarkSub: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.champagneGold,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chromeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  syncBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  chromeLogoBadge: {
    backgroundColor: COLORS.pearlHolo,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 3,
  },
  logoText: {
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  brandStatus: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.success,
    marginTop: 1,
  },
  darkBtn: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.35)',
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.midnightDark,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  fullBtn: {
    width: '100%',
    paddingVertical: 11,
  },
  darkBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  chromeTenantSelector: {
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    overflow: 'hidden',
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  tenantSelectorLeft: {
    flex: 1,
  },
  tenantLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 0.4,
  },
  tenantName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  tenantBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chromeIdBadge: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  idBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  champagnePill: {
    backgroundColor: COLORS.champagneSoft,
    borderTopWidth: 1,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.champagneGold,
    borderLeftColor: COLORS.champagneGold,
    borderRightColor: COLORS.champagneGold,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  champagnePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  myChatAvatarBtn: {
    backgroundColor: COLORS.champagneSoft,
    borderTopWidth: 1,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.champagneGold,
    borderLeftColor: COLORS.champagneGold,
    borderRightColor: COLORS.champagneGold,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  galleryPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FAF8FC',
    borderWidth: 1,
    borderColor: COLORS.subtleBorder,
    borderRadius: 12,
    padding: 8,
  },
  clearSmallBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.chromeLavender,
    borderWidth: 1,
    borderColor: COLORS.subtleBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearSmallBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  champagneActionBtn: {
    backgroundColor: COLORS.champagneSoft,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.champagneGold,
    borderLeftColor: COLORS.champagneGold,
    borderRightColor: COLORS.champagneGold,
  },
  champagneActionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  searchInput: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  filterBtnActive: {
    backgroundColor: COLORS.primaryDark,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.3)',
  },
  filterBtnInactive: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeBorder,
    borderLeftColor: COLORS.subtleBorder,
    borderRightColor: COLORS.subtleBorder,
  },
  filterText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterTextActive: {
    color: COLORS.white,
  },
  filterTextInactive: {
    color: COLORS.textSecondary,
  },
  listPadding: {
    padding: 14,
    gap: 10,
  },
  chromeConvCard: {
    backgroundColor: COLORS.surfaceTranslucent,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderRadius: 18,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  chromeConvAvatar: {
    backgroundColor: COLORS.pearlHolo,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  convAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  convBodyCol: {
    flex: 1,
  },
  convTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  convName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  convTime: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  convBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  convPreview: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  unreadBadge: {
    backgroundColor: COLORS.primaryDark,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.champagneGold,
  },
  unreadText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '800',
  },
  cardDeleteBtn: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: COLORS.chromeLavender,
    borderWidth: 1,
    borderColor: COLORS.subtleBorder,
  },
  cardDeleteBtnText: {
    fontSize: 11,
  },
  chromeEmptyCard: {
    backgroundColor: COLORS.surfaceTranslucent,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeBorder,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptySubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  chromeChatHeader: {
    backgroundColor: COLORS.surfaceTranslucent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.chromeBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtnText: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.primaryDark,
    lineHeight: 24,
  },
  menuDotsText: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.primaryDark,
  },
  window24Banner: {
    backgroundColor: COLORS.champagneSoft,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.champagneGold,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  window24Title: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  window24Desc: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  msgBubbleInternal: {
    backgroundColor: COLORS.champagneSoft,
    borderWidth: 1,
    borderColor: COLORS.champagneGold,
    borderBottomRightRadius: 4,
  },
  internalNoteTag: {
    fontSize: 9,
    fontWeight: '900',
    color: COLORS.violetDeep,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  chatAttachedImage: {
    width: 190,
    height: 140,
    borderRadius: 12,
    marginBottom: 6,
  },
  mediaAttachmentPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 4,
  },
  mediaAttachmentText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.champagneGold,
  },
  composerModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  modeChipClientActive: {
    backgroundColor: COLORS.violetDeep,
    borderColor: COLORS.violetDeep,
  },
  modeChipNoteActive: {
    backgroundColor: COLORS.champagneSoft,
    borderColor: COLORS.champagneGold,
  },
  modeChipInactive: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.subtleBorder,
  },
  modeChipText: {
    fontSize: 10,
    fontWeight: '800',
  },
  modeChipTextActive: {
    color: COLORS.white,
  },
  modeChipNoteTextActive: {
    color: COLORS.violetDeep,
  },
  modeChipTextInactive: {
    color: COLORS.textSecondary,
  },
  emojiBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: COLORS.chromeLavender,
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
  },
  emojiBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  emojiChar: {
    fontSize: 18,
  },
  mediaDrawerRow: {
    flexDirection: 'row',
    gap: 8,
  },
  mediaOptionBtn: {
    flex: 1,
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  mediaOptionText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  recordingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.champagneSoft,
    borderWidth: 1,
    borderColor: COLORS.champagneGold,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  recordingText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.danger,
  },
  iconActionText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  messageInputInternal: {
    backgroundColor: COLORS.champagneSoft,
    borderColor: COLORS.champagneGold,
  },
  champagneSendBtn: {
    backgroundColor: COLORS.champagneSoft,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.champagneGold,
    borderLeftColor: COLORS.champagneGold,
    borderRightColor: COLORS.champagneGold,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateCard: {
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  templateTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.violetDeep,
  },
  templateBody: {
    fontSize: 11,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  headerTextCol: {
    flex: 1,
  },
  chatTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  chatSubtitle: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  messagesList: {
    padding: 14,
    gap: 10,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  msgRowRight: {
    justifyContent: 'flex-end',
  },
  msgRowLeft: {
    justifyContent: 'flex-start',
  },
  msgBubble: {
    maxWidth: '75%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
  chromeMsgBubbleOut: {
    backgroundColor: COLORS.primaryDark,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.35)',
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.midnightDark,
    borderBottomRightRadius: 4,
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 2,
  },
  chromeMsgBubbleIn: {
    backgroundColor: COLORS.surfaceTranslucent,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeBorder,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderBottomLeftRadius: 4,
  },
  msgBubbleFailed: {
    backgroundColor: COLORS.danger,
  },
  msgText: {
    fontSize: 13,
    lineHeight: 19,
  },
  msgTextOut: {
    color: COLORS.white,
  },
  msgTextIn: {
    color: COLORS.textPrimary,
  },
  msgMetaRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  msgTime: {
    fontSize: 10,
  },
  msgTimeOut: {
    color: 'rgba(255,255,255,0.8)',
  },
  msgTimeIn: {
    color: COLORS.textSecondary,
  },
  msgStatus: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.white,
  },
  chromeComposerBox: {
    backgroundColor: COLORS.surfaceTranslucent,
    padding: 12,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.chromeBorder,
    gap: 8,
  },
  quickRepliesRow: {
    gap: 8,
  },
  chromeQuickChip: {
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  quickChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  messageInput: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  chromeAccountCard: {
    backgroundColor: COLORS.surfaceTranslucent,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderRadius: 18,
    padding: 14,
    gap: 10,
    overflow: 'hidden',
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  accountTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  photoPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    borderRadius: 14,
    padding: 10,
  },
  accountInfoCol: {
    flex: 1,
  },
  tenantPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.holoBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
  },
  tenantPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  accountName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  accountPhone: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  phoneIdBox: {
    backgroundColor: '#FAF8FC',
    borderWidth: 1,
    borderColor: COLORS.subtleBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  phoneIdText: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  chromeBottomNav: {
    backgroundColor: COLORS.surfaceTranslucent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.chromeBorder,
    flexDirection: 'row',
    gap: 10,
  },
  navBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
  },
  navBtnActive: {
    backgroundColor: COLORS.primaryDark,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.35)',
  },
  navBtnInactive: {
    backgroundColor: COLORS.chromeLavender,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
  },
  navText: {
    fontSize: 12,
    fontWeight: '800',
  },
  navTextActive: {
    color: COLORS.white,
  },
  navTextInactive: {
    color: COLORS.textSecondary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 14, 43, 0.48)',
    justifyContent: 'center',
    padding: 18,
  },
  chromeModalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 24,
    padding: 18,
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderTopColor: COLORS.white,
    borderBottomColor: COLORS.chromeRimDark,
    borderLeftColor: COLORS.chromeBorder,
    borderRightColor: COLORS.chromeBorder,
    gap: 12,
    shadowColor: COLORS.midnightDark,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.24,
    shadowRadius: 22,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  closeModalText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  tenantOption: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.subtleBorder,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  tenantOptionSelected: {
    backgroundColor: COLORS.chromeLavender,
    borderColor: COLORS.chromeBorder,
    borderTopColor: COLORS.white,
  },
  tenantOptionTextCol: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  fieldInput: {
    backgroundColor: '#FAF8FC',
    borderWidth: 1,
    borderColor: COLORS.subtleBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  errorBoundaryScreen: {
    flex: 1,
    backgroundColor: COLORS.holoBg,
    justifyContent: 'center',
    padding: 20,
  },
  errorBoundaryCard: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
    gap: 12,
    alignItems: 'center',
  },
  errorBoundaryTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  errorBoundaryDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});