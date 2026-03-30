import React, { useMemo, useState } from "react";
import { Button, Input, Typography } from "antd";
import { ethers } from "ethers";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";

const { Text, Title, Paragraph } = Typography;

const DEFAULT_TEXT = [
  "chain=eth",
  "to=0x000000000000000000000000000000000000dEaD",
  "amount=0.001",
].join("\n");

const SOL_RPC_URL = "https://api.mainnet-beta.solana.com";

function parseTransferText(raw) {
  const entries = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [key, ...rest] = line.split("=");
      return [key?.trim().toLowerCase(), rest.join("=").trim()];
    });

  return Object.fromEntries(entries);
}

async function transferEth({ to, amount }) {
  if (!window.ethereum) {
    throw new Error("未检测到 MetaMask 或兼容 EVM 钱包。");
  }

  const browserProvider = new ethers.BrowserProvider(window.ethereum);
  const signer = await browserProvider.getSigner();
  const tx = await signer.sendTransaction({
    to,
    value: ethers.parseEther(amount),
  });

  await tx.wait();
  return tx.hash;
}

async function transferSol({ to, amount }) {
  const provider = window.phantom?.solana;

  if (!provider?.isPhantom) {
    throw new Error("未检测到 Phantom 钱包。");
  }

  await provider.connect();

  const connection = new Connection(SOL_RPC_URL, "confirmed");
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({
    feePayer: provider.publicKey,
    recentBlockhash: blockhash,
  }).add(
    SystemProgram.transfer({
      fromPubkey: provider.publicKey,
      toPubkey: new PublicKey(to),
      lamports: Math.round(Number(amount) * LAMPORTS_PER_SOL),
    }),
  );

  const signed = await provider.signTransaction(transaction);
  const signature = await connection.sendRawTransaction(signed.serialize());
  await connection.confirmTransaction(signature, "confirmed");

  return signature;
}

export default function App() {
  const [formText, setFormText] = useState(DEFAULT_TEXT);
  const [status, setStatus] = useState("输入 chain / to / amount，然后点击按钮发起转账。");
  const [submitting, setSubmitting] = useState(false);

  const parsedPreview = useMemo(() => parseTransferText(formText), [formText]);

  async function handleTransfer() {
    try {
      setSubmitting(true);
      const payload = parseTransferText(formText);
      const chain = payload.chain?.toLowerCase();

      if (!chain || !payload.to || !payload.amount) {
        throw new Error("请完整输入 chain、to、amount。");
      }

      setStatus(`正在发起 ${chain.toUpperCase()} 转账...`);

      const hash =
        chain === "eth"
          ? await transferEth(payload)
          : chain === "sol"
            ? await transferSol(payload)
            : (() => {
                throw new Error("仅支持 chain=eth 或 chain=sol。");
              })();

      setStatus(`转账已提交，交易哈希: ${hash}`);
    } catch (error) {
      setStatus(error.message || "转账失败，请检查钱包连接和输入内容。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="page-shell">
      <section className="transfer-card">
        <Text className="eyebrow">React Hooks + Ant Design</Text>
        <Title level={2}>ETH / SOL Transfer</Title>
        <Paragraph className="hint">
          页面只使用一个文本输入和一个按钮。示例格式：
          <br />
          <Text code>chain=eth</Text>
          <br />
          <Text code>to=0x...</Text>
          <br />
          <Text code>amount=0.001</Text>
        </Paragraph>

        <Input.TextArea
          value={formText}
          onChange={(event) => setFormText(event.target.value)}
          autoSize={{ minRows: 10, maxRows: 12 }}
          className="transfer-input"
          placeholder={"chain=sol\nto=收款地址\namount=0.1"}
        />

        <Button
          type="primary"
          size="large"
          block
          loading={submitting}
          onClick={handleTransfer}
        >
          发送转账
        </Button>

        <div className="status-panel">
          <Text className="status-label">当前状态</Text>
          <Text>{status}</Text>
        </div>

        <div className="status-panel muted">
          <Text className="status-label">实时解析</Text>
          <Text>{JSON.stringify(parsedPreview)}</Text>
        </div>
      </section>
    </main>
  );
}
