import React from 'react'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import Reveal from '../components/Reveal'
import GlowCard from '../components/GlowCard'
import Btn from '../components/Btn'

const sections = [
  {
    number: '01',
    title: '我们可能处理哪些信息',
    items: [
      ['合作咨询', '当前未接通在线表单接口时，填写内容只会在本机整理为邮件草稿；只有您主动打开邮件客户端并发送后，邮件内容才会传出。'],
      ['商城订单', '创建或查询订单时，可能处理联系邮箱、商品信息、订单编号、付款方式、支付订单参考号及订单状态等履约所需信息。'],
      ['商家服务', '商家注册、店铺管理和商品交付流程可能涉及账号资料、店铺信息、商品配置、上传文件及必要的登录会话状态。'],
      ['设备与访问信息', '网站托管、浏览器运行及安全防护服务可能产生必要的技术访问记录；具体记录范围与保存期限由相关服务平台的配置决定。']
    ]
  },
  {
    number: '02',
    title: '信息如何使用',
    items: [
      ['响应咨询', '用于识别合作需求、回复咨询并跟进您主动发起的沟通。'],
      ['订单履行', '用于创建订单、核对付款参考信息、处理审核、交付商品或授权，以及处理售后问题。'],
      ['账户与安全', '用于维持商家登录状态、保护账户与订单访问，并调查异常操作或滥用行为。'],
      ['服务维护', '用于排查故障、改善网站性能和保障服务连续性。']
    ]
  },
  {
    number: '03',
    title: '服务平台与数据流转',
    items: [
      ['网站托管', 'AeRifvX 官网通过 GitHub Pages 发布。访问网站时，浏览器会从网站托管平台获取页面资源。'],
      ['商城后端', '商城订单、商家管理等功能使用 Supabase 提供的后端服务处理相关请求。'],
      ['字体资源', '网站当前引用 Google Fonts 字体资源；浏览器加载字体时，可能向该服务发起网络请求。'],
      ['主动发送邮件', '如果您使用邮件客户端发送合作申请，邮件将由您选择的邮件服务提供商处理。']
    ]
  },
  {
    number: '04',
    title: '本地存储与账户安全',
    items: [
      ['浏览器存储', '部分界面偏好和商家登录会话状态可能保存在当前浏览器本地。请勿在公共或他人设备上保持登录，使用完毕后主动退出。'],
      ['订单凭证', '订单查询需要使用创建订单时生成的访问凭证。请妥善保管，不要将订单凭证或查询链接转发给无关人员。'],
      ['敏感信息提醒', 'AeRifvX 不应通过普通网页表单向您索取钱包私钥、助记词、短信验证码或支付账户密码。任何此类索取都应视为风险信号。'],
      ['安全边界', '我们会在服务端处理需要保护的后端凭据，并对部分后台操作设置身份验证；但互联网传输和任何在线服务均无法保证绝对零风险。']
    ]
  },
  {
    number: '05',
    title: '保存期限与您的选择',
    items: [
      ['保存期限', '目前官网尚未公开适用于所有数据类型的统一保存期限。实际保存时间可能因订单履行、账户管理、安全审查及争议处理需要而不同。'],
      ['查询与更正', '您可以通过官方联系邮箱提出个人信息查询、更正或相关请求。为保护账户和订单安全，我们可能需要先核验请求者身份。'],
      ['删除请求', '您可以申请删除不再需要的信息；如信息仍需用于履行订单、处理争议或满足适用要求，我们会说明无法立即删除的范围。'],
      ['外部链接', '跳转至 STPI、PPT Studio AI 或其他第三方网站后，其数据处理行为由相应服务方负责，请同时查看对方的隐私说明。']
    ]
  }
]

export default function Privacy() {
  useSEO({
    title: '隐私与安全中心',
    description: '了解 AeRifvX 官网合作咨询、商城订单、商家账户的数据处理方式、第三方服务与安全注意事项。'
  })

  return (
    <>
      <PageHead
        eyebrow="PRIVACY & SECURITY"
        title="隐私与安全中心"
        lede="我们希望清楚说明网站功能会处理哪些信息、信息用于什么目的，以及您可以如何管理自己的数据。"
        crumbs={[{ label: 'PRIVACY & SECURITY' }]}
      />

      <section className="section">
        <div className="container" style={{ maxWidth: '1080px' }}>
          <Reveal>
            <GlowCard style={{ padding: 'clamp(1.25rem, 3vw, 2rem)', marginBottom: '2rem' }}>
              <span className="eyebrow">TRANSPARENCY FIRST</span>
              <h2 className="display-s" style={{ margin: '0.65rem 0' }}>先说明边界，再建立信任</h2>
              <p className="muted" style={{ lineHeight: 1.85 }}>
                本页面依据当前官网代码与已配置服务整理，旨在帮助您了解现有功能的数据处理情况。它不是第三方安全认证，也不替代针对具体业务、地区和合同关系所需的正式法律文件。功能或服务商发生变化时，本说明也需要同步更新。
              </p>
            </GlowCard>
          </Reveal>

          <div style={{ display: 'grid', gap: '1rem' }}>
            {sections.map(section => (
              <Reveal key={section.number}>
                <GlowCard style={{ padding: 'clamp(1.2rem, 3vw, 1.8rem)' }}>
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'baseline', marginBottom: '1.2rem' }}>
                    <span className="index-no">{section.number}</span>
                    <h2 className="display-s" style={{ fontSize: 'clamp(1.2rem, 2.5vw, 1.55rem)' }}>{section.title}</h2>
                  </div>
                  <div style={{ display: 'grid', gap: '1rem' }}>
                    {section.items.map(([title, description]) => (
                      <div key={title} style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 0.28fr) 1fr', gap: '0.9rem', paddingTop: '0.85rem', borderTop: '1px solid var(--hairline-dark)' }}>
                        <strong style={{ fontSize: '0.94rem' }}>{title}</strong>
                        <p className="muted" style={{ fontSize: '0.92rem', lineHeight: 1.8 }}>{description}</p>
                      </div>
                    ))}
                  </div>
                </GlowCard>
              </Reveal>
            ))}
          </div>

          <Reveal delay={0.08}>
            <div style={{ marginTop: '2rem', padding: '1.4rem', border: '1px solid var(--hairline-dark)', borderRadius: 'var(--radius)' }}>
              <span className="index-no">CONTACT & REQUESTS</span>
              <h2 className="display-s" style={{ margin: '0.55rem 0' }}>需要查询或处理个人信息？</h2>
              <p className="muted" style={{ lineHeight: 1.8 }}>
                请通过官方联系渠道说明请求类型、涉及的功能或订单编号。请勿在邮件中发送密码、验证码、钱包私钥或助记词。
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', marginTop: '1.1rem' }}>
                <Btn to="/contact" variant="primary">联系 AeRifvX</Btn>
                <Btn to="/search" variant="ghost">返回站内搜索</Btn>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
