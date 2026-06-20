/**
 * Weather Dashboard Application
 * Main application logic and state management
 */

const App = (() => {
    // Application state
    let state = {
        cities: [],
        favorites: [],
        searchTimeout: null
    };

    // Constants
    const STORAGE_KEYS = {
        CITIES: 'weather_dashboard_cities',
        FAVORITES: 'weather_dashboard_favorites'
    };

    const AUTO_REFRESH_INTERVAL = 5 * 60 * 1000; // 5 minutes
    let refreshInterval;

    /**
     * Initialize the application
     */
    function init() {
        loadFromStorage();
        setupEventListeners();
        renderDashboard();
        setupAutoRefresh();
    }

    /**
     * Setup event listeners
     */
    function setupEventListeners() {
        const { searchInput, searchBtn, clearAllBtn, refreshBtn } = UI.elements;

        // Search functionality
        searchBtn.addEventListener('click', handleSearch);
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') handleSearch();
        });

        // Live search
        searchInput.addEventListener('input', handleLiveSearch);

        // Control buttons
        clearAllBtn.addEventListener('click', handleClearAll);
        refreshBtn.addEventListener('click', handleRefreshAll);

        // Close search results when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.search-container')) {
                UI.clearSearchResults();
            }
        });
    }

    /**
     * Handle city search
     */
    async function handleSearch() {
        const query = UI.getSearchInput();
        if (!query) return;

        try {
            UI.showLoading();
            const results = await WeatherAPI.searchCities(query);
            
            if (results.length === 0) {
                UI.showError('No cities found. Please try another search.');
                return;
            }

            UI.displaySearchResults(results, handleCitySelect);
        } catch (error) {
            console.error('Search error:', error);
            UI.showError('Failed to search cities. Please try again.');
        } finally {
            UI.hideLoading();
        }
    }

    /**
     * Handle live search (search as you type)
     */
    async function handleLiveSearch() {
        clearTimeout(state.searchTimeout);
        const query = UI.getSearchInput();

        if (!query || query.length < 2) {
            UI.clearSearchResults();
            return;
        }

        state.searchTimeout = setTimeout(async () => {
            try {
                const results = await WeatherAPI.searchCities(query);
                UI.displaySearchResults(results, handleCitySelect);
            } catch (error) {
                console.error('Live search error:', error);
            }
        }, 300); // Debounce delay
    }

    /**
     * Handle city selection from search results
     * @param {Object} city - Selected city object
     */
    async function handleCitySelect(city) {
        // Check if city already exists
        if (state.cities.some(c => c.latitude === city.latitude && c.longitude === city.longitude)) {
            UI.showError(`${city.name} is already added to your dashboard.`);
            return;
        }

        try {
            UI.showLoading();
            const weatherData = await WeatherAPI.getWeather(
                city.latitude,
                city.longitude,
                city.name
            );

            // Add to cities list
            state.cities.push(weatherData);
            saveToStorage();
            renderDashboard();
            UI.clearSearchInput();
        } catch (error) {
            console.error('Error fetching weather:', error);
            UI.showError('Failed to fetch weather data. Please try again.');
        } finally {
            UI.hideLoading();
        }
    }

    /**
     * Handle city removal
     * @param {string} cityName - Name of city to remove
     */
    function handleRemoveCity(cityName) {
        state.cities = state.cities.filter(c => c.cityName !== cityName);
        state.favorites = state.favorites.filter(f => f !== cityName);
        saveToStorage();
        renderDashboard();
    }

    /**
     * Handle favorite toggle
     * @param {string} cityName - Name of city
     */
    function handleToggleFavorite(cityName) {
        if (state.favorites.includes(cityName)) {
            state.favorites = state.favorites.filter(f => f !== cityName);
        } else {
            state.favorites.push(cityName);
        }
        saveToStorage();
    }

    /**
     * Handle clear all cities
     */
    function handleClearAll() {
        if (state.cities.length === 0) {
            UI.showError('No cities to clear.');
            return;
        }

        const confirmed = confirm('Are you sure you want to clear all cities? This action cannot be undone.');
        if (confirmed) {
            state.cities = [];
            state.favorites = [];
            saveToStorage();
            renderDashboard();
            UI.showError('All cities have been cleared.');
        }
    }

    /**
     * Handle refresh all weather data
     */
    async function handleRefreshAll() {
        if (state.cities.length === 0) {
            UI.showError('No cities to refresh.');
            return;
        }

        try {
            UI.showLoading();

            // Fetch fresh data for all cities
            const updatedCities = await Promise.all(
                state.cities.map(city =>
                    WeatherAPI.getWeather(
                        city.latitude,
                        city.longitude,
                        city.cityName
                    )
                )
            );

            state.cities = updatedCities;
            saveToStorage();
            renderDashboard();
            UI.hideError();
        } catch (error) {
            console.error('Refresh error:', error);
            UI.showError('Failed to refresh weather data. Please try again.');
        } finally {
            UI.hideLoading();
        }
    }

    /**
     * Render the dashboard
     */
    function renderDashboard() {
        if (state.cities.length === 0) {
            UI.clearAll();
            return;
        }

        // Render weather cards
        UI.renderWeatherCards(
            state.cities,
            state.favorites,
            handleRemoveCity,
            handleToggleFavorite
        );

        // Render forecast for first city
        if (state.cities.length > 0 && state.cities[0].hourly) {
            UI.renderHourlyForecast(state.cities[0].hourly);
        }

        UI.hideError();
    }

    /**
     * Setup auto-refresh
     */
    function setupAutoRefresh() {
        refreshInterval = setInterval(() => {
            if (state.cities.length > 0) {
                handleRefreshAll();
            }
        }, AUTO_REFRESH_INTERVAL);
    }

    /**
     * Save state to localStorage
     */
    function saveToStorage() {
        try {
            localStorage.setItem(STORAGE_KEYS.CITIES, JSON.stringify(state.cities));
            localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(state.favorites));
        } catch (error) {
            console.error('Error saving to storage:', error);
        }
    }

    /**
     * Load state from localStorage
     */
    function loadFromStorage() {
        try {
            const savedCities = localStorage.getItem(STORAGE_KEYS.CITIES);
            const savedFavorites = localStorage.getItem(STORAGE_KEYS.FAVORITES);

            if (savedCities) {
                state.cities = JSON.parse(savedCities);
            }
            if (savedFavorites) {
                state.favorites = JSON.parse(savedFavorites);
            }
        } catch (error) {
            console.error('Error loading from storage:', error);
        }
    }

    /**
     * Cleanup function
     */
    function cleanup() {
        if (refreshInterval) {
            clearInterval(refreshInterval);
        }
    }

    // Handle page unload
    window.addEventListener('beforeunload', cleanup);

    // Public API
    return {
        init,
        getState: () => state
    };
})();

// Initialize application when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
