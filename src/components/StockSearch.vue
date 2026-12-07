<template>
  <div class="field field-stock-search">
    <label for="stock-search-input" class="field-label">Search by ticker</label>
    <div class="search-input-wrap">
      <input
        id="stock-search-input"
        v-model="query"
        type="search"
        role="combobox"
        aria-label="Search stocks by ticker"
        aria-autocomplete="list"
        :aria-expanded="isFocused && Boolean(query.trim())"
        :aria-controls="listboxId"
        :aria-activedescendant="
          activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
        "
        autocomplete="off"
        class="field-input"
        placeholder="Search ticker..."
        @focus="isFocused = true"
        @blur="isFocused = false"
        @input="activeIndex = -1"
        @keydown="handleKeydown"
      />

      <div
        v-if="isFocused && query.trim()"
        class="search-results"
      >
        <p v-if="loading" class="search-state">Loading stocks...</p>
        <p v-else-if="loadError" class="search-state state-error">
          Could not load stocks: {{ loadError }}
        </p>
        <ul
          v-else-if="filteredStocks.length"
          :id="listboxId"
          role="listbox"
          aria-label="Matching stock tickers"
          class="search-list"
        >
          <li
            v-for="(stock, index) in filteredStocks"
            :id="`${listboxId}-option-${index}`"
            :key="stock.symbol"
            role="option"
            :aria-selected="activeIndex === index"
            :class="{ active: activeIndex === index }"
            @mouseenter="activeIndex = index"
            @mousedown.prevent
            @click="selectStock(stock)"
          >
            <strong>{{ stock.symbol }}</strong>
            <span>{{ stock.company_name }}</span>
          </li>
        </ul>
        <p v-else class="search-state">No matching ticker found.</p>
      </div>
    </div>
    <p v-if="loadError" class="search-error">
      Could not load stock symbols: {{ loadError }}
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const emit = defineEmits(['select'])
const listboxId = 'stock-search-results'
const query = ref('')
const stocks = ref([])
const loading = ref(false)
const loadError = ref('')
const isFocused = ref(false)
const activeIndex = ref(-1)

const filteredStocks = computed(() => {
  const searchTerm = query.value.trim().toLowerCase()
  if (!searchTerm) return []

  return stocks.value.filter((stock) =>
    stock.symbol.toLowerCase().includes(searchTerm)
  )
})

onMounted(loadStocks)

async function loadStocks() {
  loading.value = true
  loadError.value = ''

  try {
    const response = await fetch('/api/v1/stocks')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const data = await response.json()
    if (
      !Array.isArray(data) ||
      data.some((stock) => !stock || typeof stock.symbol !== 'string')
    ) {
      throw new Error('Unexpected stock list response')
    }

    stocks.value = data
  } catch (error) {
    loadError.value =
      error instanceof Error ? error.message : 'Unknown error'
  } finally {
    loading.value = false
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape') {
    isFocused.value = false
    activeIndex.value = -1
    return
  }

  if (!filteredStocks.value.length) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    isFocused.value = true
    activeIndex.value = (activeIndex.value + 1) % filteredStocks.value.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    isFocused.value = true
    activeIndex.value =
      activeIndex.value <= 0
        ? filteredStocks.value.length - 1
        : activeIndex.value - 1
  } else if (
    event.key === 'Enter' &&
    (activeIndex.value >= 0 || filteredStocks.value.length === 1)
  ) {
    event.preventDefault()
    selectStock(
      filteredStocks.value[
        activeIndex.value >= 0 ? activeIndex.value : 0
      ]
    )
  }
}

function selectStock(stock) {
  emit('select', stock.symbol)
  query.value = ''
  isFocused.value = false
  activeIndex.value = -1
}
</script>

<style scoped>
.field-stock-search {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 220px;
  min-width: 180px;
}

.field-label {
  color: var(--text-muted);
  font-size: 12px;
}

.search-input-wrap {
  position: relative;
}

.field-input {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--rule);
  border-radius: 5px;
  outline: none;
  background: var(--bg-inset);
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-size: 14px;
  transition: border-color 0.15s ease;
}

.field-input:focus {
  border-color: var(--accent);
}

.search-results {
  position: absolute;
  z-index: 5;
  top: calc(100% + 4px);
  right: 0;
  left: 0;
  overflow: hidden;
  border: 1px solid var(--rule);
  border-radius: 5px;
  background: var(--bg-panel);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.3);
}

.search-list {
  max-height: 260px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.search-list li {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 10px 12px;
  cursor: pointer;
}

.search-list li + li {
  border-top: 1px solid var(--rule-soft);
}

.search-list li:hover,
.search-list li.active {
  background: var(--bg-panel-alt);
}

.search-list strong {
  color: var(--accent);
  font-family: var(--font-mono);
}

.search-list span,
.search-state,
.search-error {
  color: var(--text-muted);
  font-size: 12px;
}

.search-state {
  margin: 0;
  padding: 12px;
}

.search-error {
  margin: 6px 0 0;
  color: var(--down);
}
</style>
