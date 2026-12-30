"use client";

import { Component } from "react";

// 📌 곁 기능이 터져도 페이지 전체가 멈추지 않게(2026-11-07 — PC LEVEL 바탕으로 늘 떠 있는 항해 창이 이상한 응답에 터지면 LEVEL 이 「This page couldn't load」로 멈췄다).
//    안쪽에서 오류가 나면 그 자리만 비우고(null) 콘솔에 남긴다. onError 를 주면 그때 한 번 부른다(12/30 시즌 3 시작 영상 — 터지면 기다리던 화면들에 차례를 넘긴다)
export default class QuietBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.error(`[${this.props.name || "boundary"}]`, err);
    try { this.props.onError?.(err); } catch {}
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
