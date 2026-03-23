import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";

// ─── PWA Icon SVG (crisp, no clipping) ───────────────────────────────────────
function GabsIcon({ size = 48 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
            <rect width="100" height="100" rx="22" fill="#FF2D78" />
            <rect width="100" height="100" rx="22" fill="url(#iconGrad)" />
            <defs>
                <linearGradient id="iconGrad" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FF6EB0" />
                    <stop offset="100%" stopColor="#E31C6B" />
                </linearGradient>
            </defs>
            {/* popsicle stick */}
            <rect x="46" y="60" width="8" height="26" rx="4" fill="#FFD9A8" />
            {/* popsicle body */}
            <rect x="28" y="22" width="44" height="46" rx="22" fill="white" opacity="0.95" />
            {/* flavor stripe */}
            <rect x="28" y="42" width="44" height="10" fill="#FFB3D1" opacity="0.6" />
            {/* shine */}
            <ellipse cx="40" cy="32" rx="7" ry="9" fill="white" opacity="0.45" />
            <text x="50" y="57" textAnchor="middle" fontSize="9" fontWeight="800" fill="#E31C6B" fontFamily="serif">GABS</text>
        </svg>
    );
}

// ─── Pulse dot ────────────────────────────────────────────────────────────────
function PulseDot({ color }) {
    return (
        <span style={{ position: "relative", display: "inline-block", width: 10, height: 10 }}>
            <span style={{
                position: "absolute", inset: 0, borderRadius: "50%",
                background: color, animation: "pulse 1.8s ease-in-out infinite",
            }} />
            <span style={{ position: "absolute", inset: 2, borderRadius: "50%", background: color }} />
        </span>
    );
}

// ─── Node tipos ───────────────────────────────────────────────────────────────
const NODE = {
    start: { bg: "#FF2D78", text: "#fff", border: "#FF2D78" },
    action: { bg: "#fff", text: "#1a0a12", border: "#FFB3D1" },
    decision: { bg: "#FFF7ED", text: "#7C2D12", border: "#FED7AA" },
    pix: { bg: "#F0FDF4", text: "#14532D", border: "#86EFAC" },
    whatsapp: { bg: "#F0FDF4", text: "#14532D", border: "#86EFAC" },
    track: { bg: "#EEF2FF", text: "#312E81", border: "#C7D2FE" },
    offer: { bg: "#FDF4FF", text: "#581C87", border: "#E9D5FF" },
    pwa: { bg: "#FFF1F5", text: "#9D174D", border: "#FBCFE8" },
    notif: { bg: "#FFFBEB", text: "#78350F", border: "#FDE68A" },
    done: { bg: "#FF2D78", text: "#fff", border: "#FF2D78" },
};

// ─── Nodes do fluxo ───────────────────────────────────────────────────────────
const NODES = [
    {
        id: "start", type: "start", emoji: "🛍️",
        title: "Cliente faz o pedido",
        desc: "Acessa o link, escolhe os sabores, informa endereço e finaliza o carrinho.",
        next: ["pay_decision"],
    },
    {
        id: "pay_decision", type: "decision", emoji: "💳",
        title: "Como vai pagar?",
        desc: "O cliente escolhe a forma de pagamento antes de confirmar.",
        branches: [
            { label: "Pagar agora  · PIX", id: "pix_gen", icon: "💸" },
            { label: "Pagar na entrega", id: "whatsapp_contact", icon: "🚪" },
        ],
    },
    {
        id: "pix_gen", type: "pix", emoji: "⚡",
        title: "PIX gerado na hora",
        desc: "QR Code é gerado com o valor exato (produto + frete calculado). O cliente faz o pagamento e envia o comprovante com o número do pedido para o WhatsApp da Gabs.",
        badge: "Valor fechado com entrega",
        next: ["track"],
        whatsHint: "Envie o comprovante com #PEDIDO para o WhatsApp 📩",
    },
    {
        id: "whatsapp_contact", type: "whatsapp", emoji: "💬",
        title: "Mensagem automática no WhatsApp",
        desc: "O sistema abre uma mensagem pré-preenchida para o cliente enviar ao WhatsApp da Gabs. Isso garante o contato e confirma o pedido. Pagamento na entrega ou retirada.",
        badge: "Garante o contato",
        next: ["track"],
        whatsHint: "\"Olá! Fiz o pedido #XXXX pelo site. Vou pagar na entrega.\" 👋",
    },
    {
        id: "track", type: "track", emoji: "🔍",
        title: "Acompanhar pedido pelo link",
        desc: "O cliente recebe o link único do pedido e acompanha o status em tempo real: Confirmado → Em Produção → Pronto → Saiu p/ Entrega → Entregue.",
        statuses: ["Confirmado", "Em Produção", "Pronto", "🛵 Saiu", "✅ Entregue"],
        next: ["offer_account"],
    },
    {
        id: "offer_account", type: "offer", emoji: "✨",
        title: "Quer vantagens exclusivas?",
        desc: "Enquanto aguarda, o app propõe criar uma conta gratuita. Sem formulários chatos — só nome e WhatsApp.",
        perks: [
            { icon: "🍭", text: "Acesso antecipado a novos sabores" },
            { icon: "📋", text: "Histórico completo de pedidos" },
            { icon: "🎁", text: "Ofertas especiais para clientes cadastrados" },
            { icon: "⚡", text: "Reorder em 1 toque (seu pedido favorito)" },
        ],
        next: ["pwa_install"],
    },
    {
        id: "pwa_install", type: "pwa", emoji: "📲",
        title: "Instalar o app da Gabs",
        desc: "Após criar conta (ou mesmo sem criar), o app exibe um botão de instalação PWA. Fica no celular igual app de verdade, sem precisar da loja.",
        features: [
            "Ícone bonito na tela inicial",
            "Abre sem barra do navegador",
            "Funciona offline (cardápio em cache)",
        ],
        next: ["notif"],
    },
    {
        id: "notif", type: "notif", emoji: "🔔",
        title: "Ativar notificações do pedido",
        desc: "Com o app instalado, o sistema pede permissão para notificar. Cada mudança de status chega como push notification — mesmo com a tela bloqueada.",
        examples: [
            "\"Seu pedido foi confirmado! 🍭\"",
            "\"Pronto! Saindo pra sua casa 🛵\"",
            "\"Entregue! Que delícia! 💖\"",
        ],
        next: ["done"],
    },
    {
        id: "done", type: "done", emoji: "🎉",
        title: "Experiência completa!",
        desc: "O cliente tem pedido rastreado, app instalado, notificações ativas e histórico salvo. Na próxima compra, tudo já está no lugar.",
    },
];

const nodeMap = Object.fromEntries(NODES.map(n => [n.id, n]));

// ─── StatusBar mini ───────────────────────────────────────────────────────────
function MiniStatusBar({ statuses }) {
    const [active, setActive] = useState(0);
    useEffect(() => {
        const t = setInterval(() => setActive(a => (a + 1) % statuses.length), 900);
        return () => clearInterval(t);
    }, []);
    return (
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
            {statuses.map((s, i) => (
                <span key={i} style={{
                    fontSize: 11, padding: "2px 8px", borderRadius: 999, fontWeight: 700,
                    background: i === active ? "#6366F1" : "#E0E7FF",
                    color: i === active ? "white" : "#4338CA",
                    transition: "all 0.3s",
                }}>{s}</span>
            ))}
        </div>
    );
}

// ─── PWA Mock ─────────────────────────────────────────────────────────────────
function PwaMockup() {
    return (
        <div style={{
            display: "flex", alignItems: "center", gap: 12, marginTop: 10,
            background: "white", borderRadius: 14, padding: "10px 14px",
            border: "1.5px solid #FBCFE8", boxShadow: "0 2px 8px rgba(255,45,120,0.1)",
        }}>
            <GabsIcon size={44} />
            <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: "#1a0a12" }}>Gab's Doces</p>
                <p style={{ margin: "1px 0 0", fontSize: 11, color: "#999" }}>gabs.app · Adicionar à tela inicial</p>
            </div>
            <div style={{
                background: "#FF2D78", color: "white", borderRadius: 10, padding: "5px 12px",
                fontSize: 12, fontWeight: 800, cursor: "pointer",
            }}>
                Instalar
            </div>
        </div>
    );
}

// ─── Card do nó ───────────────────────────────────────────────────────────────
function FlowNode({ node, active, onToggle, branchChoice, onBranch }) {
    const style = NODE[node.type] || NODE.action;
    const isOpen = active === node.id;

    const baseStyle = {
        borderRadius: 20,
        border: `2px solid ${isOpen ? style.border : "rgba(0,0,0,0.08)"}`,
        background: isOpen ? style.bg : "white",
        cursor: "pointer",
        overflow: "hidden",
        boxShadow: isOpen ? `0 6px 24px ${style.border}44` : "0 1px 8px rgba(0,0,0,0.06)",
        transition: "all 0.25s ease",
    };

    if (node.type === "start" || node.type === "done") {
        return (
            <motion.div
                layout
                onClick={() => onToggle(node.id)}
                style={{
                    ...baseStyle,
                    background: "#FF2D78",
                    border: "none",
                    textAlign: "center",
                    padding: "18px 28px",
                    maxWidth: 340,
                    margin: "0 auto",
                }}
            >
                <span style={{ fontSize: 28 }}>{node.emoji}</span>
                <p style={{ margin: "6px 0 0", fontWeight: 900, color: "white", fontSize: 17 }}>{node.title}</p>
                {isOpen && <p style={{ margin: "6px 0 0", color: "rgba(255,255,255,0.85)", fontSize: 13 }}>{node.desc}</p>}
            </motion.div>
        );
    }

    return (
        <motion.div layout style={baseStyle} onClick={() => onToggle(node.id)}>
            <div style={{ padding: "16px 18px 14px" }}>
                {/* Header */}
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    <span style={{ fontSize: 26, lineHeight: 1 }}>{node.emoji}</span>
                    <div style={{ flex: 1 }}>
                        {node.type === "decision" && (
                            <span style={{ fontSize: 10, fontWeight: 800, color: "#D97706", background: "#FEF3C7", padding: "2px 8px", borderRadius: 999, letterSpacing: 1, display: "inline-block", marginBottom: 4 }}>
                                DECISÃO
                            </span>
                        )}
                        <p style={{ margin: 0, fontWeight: 800, fontSize: 15, color: style.text, lineHeight: 1.3 }}>{node.title}</p>
                        {node.badge && (
                            <span style={{ fontSize: 10, fontWeight: 700, color: "#15803D", background: "#DCFCE7", padding: "2px 8px", borderRadius: 999, marginTop: 4, display: "inline-block" }}>
                                {node.badge}
                            </span>
                        )}
                    </div>
                    <motion.div
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        style={{ color: "#ccc", fontSize: 14, flexShrink: 0 }}
                    >▾</motion.div>
                </div>

                {/* Expanded */}
                <AnimatePresence>
                    {isOpen && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            style={{ overflow: "hidden" }}
                        >
                            <p style={{ margin: "10px 0 0", fontSize: 13, color: "#555", lineHeight: 1.6 }}>{node.desc}</p>

                            {/* PIX hint */}
                            {node.whatsHint && (
                                <div style={{ marginTop: 10, background: "#DCFCE7", borderRadius: 12, padding: "8px 12px", display: "flex", gap: 8, alignItems: "flex-start" }}>
                                    <span style={{ fontSize: 16 }}>💬</span>
                                    <p style={{ margin: 0, fontSize: 12, color: "#15803D", fontStyle: "italic", lineHeight: 1.5 }}>{node.whatsHint}</p>
                                </div>
                            )}

                            {/* Statuses */}
                            {node.statuses && <MiniStatusBar statuses={node.statuses} />}

                            {/* Perks */}
                            {node.perks && (
                                <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                                    {node.perks.map((p, i) => (
                                        <div key={i} style={{ display: "flex", gap: 6, alignItems: "center", background: "white", borderRadius: 10, padding: "6px 10px", border: "1px solid #E9D5FF" }}>
                                            <span style={{ fontSize: 15 }}>{p.icon}</span>
                                            <span style={{ fontSize: 11, fontWeight: 600, color: "#581C87", lineHeight: 1.3 }}>{p.text}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* PWA mockup */}
                            {node.type === "pwa" && (
                                <>
                                    <PwaMockup />
                                    <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                                        {node.features.map((f, i) => (
                                            <span key={i} style={{ fontSize: 11, background: "#FFF1F5", color: "#9D174D", padding: "3px 9px", borderRadius: 999, fontWeight: 600, border: "1px solid #FBCFE8" }}>
                                                ✓ {f}
                                            </span>
                                        ))}
                                    </div>
                                </>
                            )}

                            {/* Push notifications */}
                            {node.examples && (
                                <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                                    {node.examples.map((e, i) => (
                                        <div key={i} style={{
                                            display: "flex", gap: 10, alignItems: "center",
                                            background: "white", borderRadius: 12, padding: "8px 12px",
                                            border: "1px solid #FDE68A",
                                        }}>
                                            <GabsIcon size={24} />
                                            <div>
                                                <p style={{ margin: 0, fontSize: 10, color: "#78350F", fontWeight: 700 }}>Gab's Doces</p>
                                                <p style={{ margin: 0, fontSize: 12, color: "#1a0a12" }}>{e}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Branch buttons */}
            {node.branches && isOpen && (
                <div style={{ display: "flex", gap: 0, borderTop: "1.5px dashed #FED7AA" }}>
                    {node.branches.map((b) => (
                        <button
                            key={b.id}
                            onClick={(e) => { e.stopPropagation(); onBranch(b.id); }}
                            style={{
                                flex: 1, padding: "12px 8px", border: "none",
                                background: branchChoice === b.id ? "#FFF7ED" : "white",
                                color: branchChoice === b.id ? "#C2410C" : "#555",
                                fontWeight: branchChoice === b.id ? 800 : 600,
                                fontSize: 12, cursor: "pointer",
                                borderRight: b.id !== node.branches[node.branches.length - 1].id ? "1px solid #FED7AA" : "none",
                                transition: "all 0.2s",
                            }}
                        >
                            {b.icon} {b.label}
                        </button>
                    ))}
                </div>
            )}
        </motion.div>
    );
}

// ─── Conector ─────────────────────────────────────────────────────────────────
function Connector({ fromBranch, label }) {
    return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0, position: "relative", padding: "2px 0" }}>
            <div style={{ width: 2, height: 24, background: "linear-gradient(to bottom, #FFB3D1, #FF2D78)", borderRadius: 2 }} />
            {fromBranch && (
                <span style={{
                    fontSize: 10, fontWeight: 700, color: "#BE185D", background: "#FFF1F5",
                    padding: "2px 10px", borderRadius: 999, border: "1px solid #FBCFE8",
                    margin: "2px 0",
                }}>{fromBranch}</span>
            )}
            {fromBranch && <div style={{ width: 2, height: 16, background: "#FF2D78", borderRadius: 2 }} />}
            <div style={{
                width: 8, height: 8, borderRadius: "50%",
                background: "#FF2D78", boxShadow: "0 0 0 3px #FFB3D1",
            }} />
        </div>
    );
}

// ─── App principal ────────────────────────────────────────────────────────────
export default function FlowDiagram() {
    const [active, setActive] = useState("start");
    const [branch, setBranch] = useState(null);

    const toggle = (id) => setActive(prev => prev === id ? null : id);

    // Sequência do fluxo (inclui bifurcação)
    const sequence = [
        { node: "start" },
        { connector: true },
        { node: "pay_decision" },
        branch === "pix_gen" ? { connector: true, branchLabel: "💸 PIX" } : null,
        branch === "pix_gen" ? { node: "pix_gen" } : null,
        branch === "whatsapp_contact" ? { connector: true, branchLabel: "🚪 Na entrega" } : null,
        branch === "whatsapp_contact" ? { node: "whatsapp_contact" } : null,
        branch ? { connector: true } : null,
        branch ? { node: "track" } : null,
        branch ? { connector: true } : null,
        branch ? { node: "offer_account" } : null,
        branch ? { connector: true } : null,
        branch ? { node: "pwa_install" } : null,
        branch ? { connector: true } : null,
        branch ? { node: "notif" } : null,
        branch ? { connector: true } : null,
        branch ? { node: "done" } : null,
    ].filter(Boolean);

    return (
        <div style={{
            minHeight: "100vh",
            background: "linear-gradient(160deg, #FFF1F5 0%, #FEF6FF 50%, #F0F4FF 100%)",
            fontFamily: "'Georgia', 'Times New Roman', serif",
            padding: "32px 16px 60px",
        }}>
            <style>{`
        @keyframes pulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.8);opacity:0} }
        * { box-sizing: border-box; }
      `}</style>

            {/* Header */}
            <div style={{ textAlign: "center", marginBottom: 32 }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                    <GabsIcon size={40} />
                    <div style={{ textAlign: "left" }}>
                        <p style={{ margin: 0, fontWeight: 900, fontSize: 20, color: "#FF2D78", lineHeight: 1 }}>Gab's Doces</p>
                        <p style={{ margin: 0, fontSize: 11, color: "#BE185D", fontWeight: 600 }}>FLUXO DO PEDIDO</p>
                    </div>
                </div>
                <h1 style={{ fontSize: "clamp(22px, 5vw, 36px)", fontWeight: 900, color: "#1a0a12", margin: "0 0 8px", lineHeight: 1.2 }}>
                    Da escolha à entrega 🍭
                </h1>
                <p style={{ color: "#7C2D5E", fontSize: 14, margin: 0 }}>
                    Toque em cada etapa para ver os detalhes
                </p>
            </div>

            {/* Flow */}
            <div style={{ maxWidth: 480, margin: "0 auto", display: "flex", flexDirection: "column", alignItems: "stretch" }}>
                {sequence.map((item, i) => {
                    if (!item) return null;
                    if (item.connector) return (
                        <Connector key={`c-${i}`} fromBranch={item.branchLabel} />
                    );
                    const node = nodeMap[item.node];
                    if (!node) return null;
                    return (
                        <FlowNode
                            key={node.id}
                            node={node}
                            active={active}
                            onToggle={toggle}
                            branchChoice={branch}
                            onBranch={(id) => { setBranch(id); setActive(id); }}
                        />
                    );
                })}

                {/* Prompt to choose branch */}
                {!branch && (
                    <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        style={{
                            marginTop: 8,
                            background: "#FFF7ED",
                            borderRadius: 16,
                            padding: "14px 16px",
                            border: "1.5px dashed #FED7AA",
                            textAlign: "center",
                        }}
                    >
                        <p style={{ margin: 0, fontSize: 13, color: "#C2410C", fontWeight: 700 }}>
                            👆 Abra "Como vai pagar?" e escolha uma opção para ver o fluxo completo
                        </p>
                    </motion.div>
                )}
            </div>

            {/* Legend */}
            <div style={{
                maxWidth: 480, margin: "28px auto 0",
                background: "white", borderRadius: 18, padding: "14px 20px",
                boxShadow: "0 1px 8px rgba(0,0,0,0.06)",
            }}>
                <p style={{ margin: "0 0 10px", fontSize: 11, fontWeight: 800, color: "#BE185D", textTransform: "uppercase", letterSpacing: 1 }}>
                    Legenda
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {[
                        { color: "#86EFAC", label: "Pagamento / WhatsApp" },
                        { color: "#C7D2FE", label: "Rastreamento" },
                        { color: "#E9D5FF", label: "Engajamento" },
                        { color: "#FDE68A", label: "Notificações" },
                        { color: "#FED7AA", label: "Decisão" },
                    ].map(l => (
                        <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <div style={{ width: 10, height: 10, borderRadius: 3, background: l.color }} />
                            <span style={{ fontSize: 11, color: "#555", fontWeight: 600 }}>{l.label}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}